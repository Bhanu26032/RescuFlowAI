import { it, expect, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fork, execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { pool } from "./support";
import { Store, transaction } from "../../src/lib/db/store";
import { desk } from "../../src/lib/ops/http";
import { Tms } from "../../src/lib/tms/client";
const pw = process.env.RESCUE_TEST_PASSWORD!;
const url =
  "postgresql://rescue_test:" +
  pw +
  "@127.0.0.1:" +
  process.env.RESCUE_TEST_PORT +
  "/rf_validation";
const db = new Pool({ connectionString: url });
const base = {
  NODE_ENV: "production" as const,
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  TMP: process.env.TMP,
  RF_RUNTIME: "validation",
  ENABLE_SANDBOX_DESK: "false",
  ENABLE_EVAL_API: "false",
  WORKER_POLLING: "false",
  AI_PROVIDER: "",
  AI_MODEL: "",
  OPENAI_API_KEY: "",
  OPENAI_MODEL: "",
  NEXT_TELEMETRY_DISABLED: "1",
};
const migrate = {
  ...base,
  MIGRATION_DATABASE_URL: url,
  DB_RUNTIME_ROLE: "rf_runtime",
};
async function run(name: string, env: NodeJS.ProcessEnv, args: string[] = []) {
  try {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        ...(["start-worker", "create-operator"].includes(name)
          ? ["--conditions=react-server"]
          : []),
        "scripts/" + name + ".mjs",
        ...args,
      ],
      { windowsHide: true, env, timeout: 20000 },
    );
    if (
      [pw, env.TMS_API_KEY, env.APP_ENCRYPTION_KEY].some(
        (v) => v && stdout.includes(v),
      )
    )
      throw Error("disclosure");
    return true;
  } catch (e) {
    if (e instanceof Error && e.message === "disclosure") throw e;
    return false;
  }
}
afterAll(async () => {
  await db.end();
  await pool.end();
});
it("serializes concurrent release jobs and preserves existing records on retry", async () => {
  await pool.query("CREATE DATABASE rf_validation");
  if (!/^[0-9a-f]{64}$/.test(pw)) throw Error();
  await db.query("CREATE ROLE rf_runtime LOGIN PASSWORD '" + pw + "'");
  await db.query("CREATE SCHEMA rescue");
  expect(await run("migrate", migrate)).toBe(false);
  await db.query("ALTER SCHEMA rescue RENAME TO existing_unmanaged");
  expect(
    await Promise.all([run("migrate", migrate), run("migrate", migrate)]),
  ).toEqual([true, true]);
  expect(
    (
      await db.query(
        "SELECT has_table_privilege('rf_runtime','rescue.deployment_migrations','UPDATE') AS mutable",
      )
    ).rows[0].mutable,
  ).toBe(false);
  expect(
    (await db.query("SELECT name FROM rescue.deployment_migrations")).rowCount,
  ).toBe(6);
  await db.query(
    "INSERT INTO rescue.tenants(credential_hash) VALUES('validation-marker')",
  );
  expect(await run("migrate", migrate)).toBe(true);
  expect(
    (
      await db.query(
        "SELECT 1 FROM rescue.tenants WHERE credential_hash='validation-marker'",
      )
    ).rowCount,
  ).toBe(1);
}, 45000);
it("startup refuses missing dependencies without silently starting a demo", async () => {
  expect(await run("start-web", base)).toBe(false);
  expect(await run("start-worker", base)).toBe(false);
});
it("serves judge views with a read-only role and denies mutations and transcript review", async () => {
  await pool.query("CREATE DATABASE rf_judge");
  const owner = new Pool({ connectionString: new URL("rf_judge", url).href });
  const readerUrl = new URL("rf_judge", url);
  readerUrl.username = "rf_judge_reader";
  const reader = new Pool({ connectionString: readerUrl.href });
  try {
    const { readFileSync } = await import("node:fs");
    for (const file of ["001_tms", "002_conversations_jobs", "003_ai", "004_integrity", "005_operations", "006_evaluation"])
      await owner.query(readFileSync(`supabase/migrations/${file}.sql`, "utf8"));
    if (!/^[0-9a-f]{64}$/.test(pw)) throw Error("test password");
    await owner.query("CREATE ROLE rf_judge_reader LOGIN PASSWORD '" + pw + "'");
    await owner.query("GRANT USAGE ON SCHEMA rescue TO rf_judge_reader; GRANT SELECT ON ALL TABLES IN SCHEMA rescue TO rf_judge_reader");
    const tms = new Tms(randomUUID(), { reserve: async () => 0, pause: async () => {} });
    const secret = randomUUID();
    const seeded = await Store.bind(owner, tms, secret);
    await transaction(owner, (db) => seeded.save(db, {
      ndr_id: "demo-test-ndr", awb: "demo-test-shipment", reason_code: "CUSTOMER_REFUSED",
    }, "open"));
    const store = await Store.bindDemoReader(reader, tms, secret, 300);
    const origin = "https://judge.example.invalid";
    const request = (body: object, requestOrigin = origin) => desk(new Request(origin + "/api/ops", {
      method: "POST",
      headers: { origin: requestOrigin, "x-rescue-ops": "1", "content-type": "application/json" },
      body: JSON.stringify(body),
    }), store, origin, true, undefined, undefined, [], undefined, undefined, true);

    for (const screen of ["overview", "shipments", "inbox", "brands", "analytics", "system", "evaluation"])
      expect((await request({ command: "view", screen, filters: {} })).status).toBe(200);
    const { rows } = await (await request({ command: "view", screen: "shipments", filters: {} })).json();
    expect(rows).toHaveLength(1);
    const { detail } = await (await request({ command: "view", screen: "shipments", record: rows[0].id, filters: {} })).json();
    expect(detail).toMatchObject({ awb: "demo-test-shipment", transcriptVisible: false, messages: [] });
    expect((await request({ command: "takeover" })).status).toBe(403);
    expect((await request({ command: "view", screen: "inbox", reveal: true, filters: {} })).status).toBe(403);
    expect((await request({ command: "view", screen: "inbox", filters: {} }, "https://other.example.invalid")).status).toBe(403);
    await expect(reader.query("UPDATE rescue.ndrs SET status='closed'")).rejects.toMatchObject({ code: "42501" });
  } finally {
    await reader.end();
    await owner.end();
  }
}, 20000);
it("starts production web and worker independently and restores a stale heartbeat after restart", async () => {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const addr = socket.address();
  if (!addr || typeof addr === "string") throw Error();
  const port = String(addr.port);
  socket.close();
  await once(socket, "close");
  const env = {
    ...base,
    PORT: port,
    APP_BASE_URL: "http://127.0.0.1:" + port,
    DATABASE_URL: url.replace("rescue_test:", "rf_runtime:"),
    TMS_API_KEY: randomUUID(),
    TMS_BASE_URL: "https://d2fx6o52qv8n2b.cloudfront.net",
    APP_ENCRYPTION_KEY: randomUUID(),
    SESSION_SECRET: randomUUID(),
  };
  const start = (name: string) =>
    fork("scripts/start-" + name + ".mjs", [], {
      execArgv: name === "worker" ? ["--conditions=react-server"] : [],
      silent: true,
      env,
    });
  const account = {
    ...env,
    OPERATOR_LOGIN: randomUUID(),
    OPERATOR_PASSWORD: randomUUID(),
    OPERATOR_ROLE: "administrator",
  };
  expect(await run("create-operator", account)).toBe(true);
  expect(await run("create-operator", account)).toBe(false);
  const web = start("web");
  try {
    for (let i = 0; i < 100; i++) {
      if (web.exitCode !== null) throw Error("web exited");
      try {
        if ((await fetch(env.APP_BASE_URL + "/api/health/live")).ok) break;
      } catch {}
      await delay(150);
    }
    const ready = await fetch(env.APP_BASE_URL + "/api/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.headers.get("x-request-id")).toBeTruthy();
    expect(await ready.json()).toEqual({ ready: true, ai: "unavailable" });
    expect(await run("check-service", env, ["web"])).toBe(true);
    for (const path of [
      "/api/eval/conversations",
      "/api/eval/conversations/opaque/messages",
    ]) {
      expect(
        (await fetch(env.APP_BASE_URL + path, { method: "POST", body: "{}" }))
          .status,
      ).toBe(404);
    }
    for (let i = 0; i < 2; i++) {
      expect(await run("check-service", env, ["worker"])).toBe(false);
      const w = start("worker");
      const timer = setTimeout(() => w.kill(), 10000);
      try {
        expect(
          (await Promise.race([once(w, "message"), once(w, "exit")]))[0],
        ).toBe("ready");
        expect(await run("check-service", env, ["worker"])).toBe(true);
        const exit = once(w, "exit");
        w.send("shutdown");
        expect((await exit)[0]).toBe(0);
      } finally {
        clearTimeout(timer);
        if (w.exitCode === null) w.kill();
      }
      await db.query(
        "UPDATE rescue.worker_heartbeats SET seen_at=now()-interval '60 seconds'",
      );
    }
    expect(
      (await db.query("SELECT 1 FROM rescue.scheduled_jobs")).rowCount,
    ).toBe(0);
    expect((await db.query("SELECT 1 FROM rescue.brands")).rowCount).toBe(0);
    expect(
      await run("start-worker", { ...env, AI_PROVIDER: "local" }, ["--once"]),
    ).toBe(true);
    await db.query(
      "ALTER TABLE rescue.worker_heartbeats RENAME TO unavailable_heartbeats",
    );
    const res = await fetch(env.APP_BASE_URL + "/api/health/ready");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ready: false });
    expect((await fetch(env.APP_BASE_URL + "/api/health/live")).status).toBe(
      200,
    );
  } finally {
    if (web.exitCode === null) {
      const exit = once(web, "exit");
      web.kill();
      await exit;
    }
  }
}, 50000);
it("refuses modified migration history without resetting the schema", async () => {
  await db.query(
    "UPDATE rescue.deployment_migrations SET digest='changed' WHERE name='001_tms'",
  );
  expect(await run("migrate", migrate)).toBe(false);
  expect(
    (
      await db.query(
        "SELECT 1 FROM rescue.tenants WHERE credential_hash='validation-marker'",
      )
    ).rowCount,
  ).toBe(1);
});
