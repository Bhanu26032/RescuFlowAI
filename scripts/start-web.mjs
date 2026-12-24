import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import {
  runtimeConfig,
  hostedDeskKey,
  schemaReady,
  workstation,
  logEvent,
} from "../dist/config/runtime.js";
const correlation = randomUUID();
process.env.NODE_ENV = "production";
try {
  hostedDeskKey(process.env);
  const { database, ai } = runtimeConfig(process.env);
  const probe = new Pool(database);
  try {
    await schemaReady(probe, workstation(process.env));
  } finally {
    await probe.end();
  }
  logEvent(ai ? "starting" : "starting_ai_unavailable", correlation, "web");
  // Run the Next CLI in this process so the supervisor's signals reach it directly.
  process.argv = [
    process.execPath,
    "next",
    "start",
    "-H",
    (workstation(process.env) && process.env.RF_WORKSTATION_DOCKER !== "1") ||
    (process.env.RF_RUNTIME === "validation" &&
    new URL(database.connectionString).hostname === "127.0.0.1")
      ? "127.0.0.1"
      : "0.0.0.0",
  ];
  await import("next/dist/bin/next");
} catch {
  logEvent("startup_failed", correlation, "web");
  process.exitCode = 1;
}
