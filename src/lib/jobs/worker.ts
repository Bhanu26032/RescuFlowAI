import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { getFoundation } from "../config/server";
import { openDatabase, connectTenant, transaction } from "../db/store";
import { seedBrands } from "../conversations/policy";
import { Agent } from "../ai/agent";
import { configured } from "../ai/provider";

import { beat } from "./heartbeat";
import { randomUUID } from "node:crypto";
import { logEvent, schemaReady } from "../config/runtime";
const correlation = randomUUID();
const log = (event: string) => logEvent(event, correlation);
async function main() {
  const config = getFoundation();
  if (!config.success) throw Error("configuration");
  const pool = openDatabase();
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
    if (managed) await schemaReady(pool);
    const s = await connectTenant(pool);
    const provider = configured();
    const handlers = new Agent(s, provider).jobs;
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
    await pool.end();
    if (process.connected) process.disconnect();
  }
  log("stopped");
}
main().catch(() => {
  log("startup_or_shutdown_failed");
  process.exitCode = 1;
});
