import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { getFoundation } from "../config/server";
import { openDatabase, connectTenant, transaction } from "../db/store";
import { seedBrands } from "../conversations/policy";
import { Agent } from "../ai/agent";
import { configured } from "../ai/provider";

import { beat } from "./heartbeat";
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
    const s = await connectTenant(pool);
    const provider = configured();
    const handlers = new Agent(s, provider).jobs;
    await seedBrands(s);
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
    let nextBeat = 0;
    let cleanup = Date.now() + 3600000;
    console.info("Worker ready");
    process.send?.("ready");
    const loop = async () => {
      while (!stopping) {
        try {
          if (heartbeat && Date.now() >= nextBeat) {
            nextBeat = Date.now() + 10000;
            await beat(s);
          }
          if (Date.now() >= cleanup) {
            cleanup = Date.now() + 3600000;
            await purge();
          }
          if (!(await handlers.step(polling))) await delay(500);
        } catch {
          console.error("Worker database operation failed");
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
  console.info("Worker stopped");
}
main().catch(() => {
  console.error("Worker startup or shutdown failed");
  process.exitCode = 1;
});
