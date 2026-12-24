import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { getFoundation } from "../config/server";
import { openDatabase, connectTenant, transaction } from "../db/store";
import { seedBrands } from "../conversations/policy";
import { Agent } from "../ai/agent";
import { configured } from "../ai/provider";

import { beat } from "./heartbeat";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { logEvent, schemaReady, workstation } from "../config/runtime";
const correlation = randomUUID();
const log = (event: string) => logEvent(event, correlation);
let startup = "configuration";
async function main() {
  const config = getFoundation();
  if (!config.success) throw Error("configuration");
  startup = "database_configuration";
  const pool = openDatabase();
  let lock: Client | undefined;
  let stopping = false;
  function stop() {
    stopping = true;
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  if (process.send)
    process.on("message", (message) => {
      if (message === "shutdown") stop();
    });
  try {
    const managed = process.env.NODE_ENV === "production";
    startup = "database_connection";
    await pool.query("SELECT 1");
    startup = "database_schema";
    if (managed) await schemaReady(pool, workstation(process.env));
    // A PostgreSQL session lock spans native and Docker workers on this DB.
    if (pool.options.connectionString && new URL(pool.options.connectionString).pathname === "/rf_app") {
      startup = "local_worker_lock";
      lock = new Client(pool.options);
      lock.on("error", stop);
      lock.on("end", stop);
      await lock.connect();
      if (!(await lock.query("SELECT pg_try_advisory_lock(824011) AS acquired")).rows[0].acquired)
        throw Error("worker already running");
    }
    startup = "tenant_binding";
    const s = await connectTenant(pool);
    startup = "agent_configuration";
    const provider = configured();
    const handlers = new Agent(s, provider).jobs;
    startup = "job_initialization";
    if (!managed) await seedBrands(s);
    if (provider) await handlers.queue.wakeMessaging();
    const polling = config.data.WORKER_POLLING;
    if (polling) await handlers.queue.schedulePolls();
    async function purge() {
      await transaction(pool, (db) =>
        db.query(
          "DELETE FROM rescue.evaluator_credentials WHERE expires<=clock_timestamp()",
        ),
      );
    }
    await purge();
    const heartbeat = (
      await pool.query(
        "SELECT to_regclass('rescue.worker_heartbeats') AS table",
      )
    ).rows[0].table;
    if (heartbeat) await beat(s);
    let nextBeat = Date.now() + 10000;
    let cleanup = Date.now() + 3600000;
    log(provider ? "ready" : "ready_ai_unavailable");
    startup = "shutdown";
    process.send?.("ready");
    const scheduled = process.argv.includes("--once");
    const until = Date.now() + 20000;
    let remaining = 10;
    const loop = async () => {
      while (
        !stopping &&
        (!scheduled || (remaining-- > 0 && Date.now() < until))
      ) {
        try {
          if (heartbeat && Date.now() >= nextBeat) {
            nextBeat = Date.now() + 10000;
            await beat(s);
          }
          if (Date.now() >= cleanup) {
            cleanup = Date.now() + 3600000;
            await purge();
          }
          if (!(await handlers.step(polling))) {
            if (scheduled) return;
            await delay(500);
          }
        } catch {
          if (scheduled) throw Error("batch failed");
          log("database_operation_failed");
          await delay(1000);
        }
      }
    };
    await Promise.all(
      Array.from({ length: config.data.WORKER_CONCURRENCY }, loop),
    );
  } finally {
    await lock?.end();
    await pool.end();
    if (process.connected) process.disconnect();
  }
  log("stopped");
}
main().catch(() => {
  log(startup + "_failed");
  process.exitCode = 1;
});
