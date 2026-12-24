import { randomUUID } from "node:crypto";
import { it, expect, vi } from "vitest";
import { databaseOptions, runtimeConfig, workstationFixtureKey } from "../../src/lib/config/runtime";
import { Tms } from "../../src/lib/tms/client";
vi.mock("server-only", () => ({}));
const url = new URL("postgresql://db.example.invalid/rescue");
url.username = randomUUID();
url.password = randomUUID();
const env = {
  RF_RUNTIME: "hosted",
  APP_BASE_URL: "https://example.invalid",
  DATABASE_URL: url.href,
  TMS_API_KEY: randomUUID(),
  APP_ENCRYPTION_KEY: randomUUID(),
  SESSION_SECRET: randomUUID(),
  TMS_BASE_URL: "https://d2fx6o52qv8n2b.cloudfront.net",
};
it("requires verified TLS and bounds hosted pool use", () => {
  const { database, config, ai } = runtimeConfig({
    ...env,
    DB_CA_PEM: "first\\nsecond",
  });
  expect(database).toMatchObject({
    ssl: { rejectUnauthorized: true, ca: "first\nsecond" },
    max: 8,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    query_timeout: 6000,
  });
  expect([config.ENABLE_EVAL_API, config.WORKER_POLLING, ai]).toEqual([
    false,
    false,
    false,
  ]);
  for (const suffix of [
    "rf_demo",
    "rf_app",
    "rf_%65val",
    "rf_validation",
    "rescue_test",
    "app?sslmode=disable",
    "app?host=localhost",
  ])
    expect(() =>
      databaseOptions(new URL(suffix, url).href, env, true),
    ).toThrow();
});
it("refuses developer and migration inputs and unsafe hosted configuration", () => {
  for (const overrides of [
    { RF_RUNTIME: "development" },
    { RF_BROWSER_TEST: "1" },
    { EVAL_RUN_ID: randomUUID() },
    { MIGRATION_DATABASE_URL: url.href },
    { SESSION_SECRET: env.APP_ENCRYPTION_KEY },
    { APP_BASE_URL: "http://example.invalid" },
    { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { DB_POOL_MAX: "41" },
    { TMS_BASE_URL: "https://example.invalid" },
    { OPERATOR_PASSWORD: randomUUID() },
  ])
    expect(() => runtimeConfig({ ...env, ...overrides })).toThrow();
});
it("requires a configured provider before polling or enabling evaluator traffic", () => {
  for (const overrides of [
    { ENABLE_EVAL_API: "true" },
    { WORKER_POLLING: "true" },
    { OPENAI_MODEL: "model" },
    { OPENAI_API_KEY: randomUUID() },
    { AI_INPUT_USD_PER_M: "1" },
  ])
    expect(() => runtimeConfig({ ...env, ...overrides })).toThrow();
  expect(
    runtimeConfig({
      ...env,
      AI_PROVIDER: "openai",
      OPENAI_MODEL: "model",
      OPENAI_API_KEY: randomUUID(),
      ENABLE_EVAL_API: "true",
    }).ai,
  ).toBe(true);
});
it("requires a separate reporting database with a scoped tenant", () => {
  const report = { ...env, EVALUATION_DATABASE_URL: url.href };
  expect(() => runtimeConfig(report)).toThrow();
  const scoped = { ...report, EVALUATION_TENANT_ID: randomUUID() };
  expect(() => runtimeConfig(scoped)).toThrow();
  expect(() =>
    runtimeConfig({
      ...scoped,
      EVALUATION_DATABASE_URL: new URL("reports", url).href,
    }),
  ).not.toThrow();
});
it("confines the hosted judge reader and simulation worker to their dedicated logins", () => {
  const target = new URL("rf_judge", url);
  target.username = "rf_judge_reader";
  const demo = {
    ...env,
    RF_RUNTIME: "hosted-demo",
    DATABASE_URL: target.href,
    TMS_API_KEY: workstationFixtureKey,
    AI_PROVIDER: "local",
  };
  expect(runtimeConfig(demo).ai).toBe(true);
  for (const override of [
    { DATABASE_URL: new URL("private_archive", target).href },
    { WORKER_POLLING: "true" },
    { ENABLE_EVAL_API: "true" },
    { ENABLE_SANDBOX_DESK: "true" },
    { TMS_API_KEY: randomUUID() },
    { OPENAI_API_KEY: randomUUID() },
    { RF_RUNTIME: "hosted-demo-worker" },
  ]) expect(() => runtimeConfig({ ...demo, ...override })).toThrow();
  const reporter = new URL("rf_judge_reports", target);
  reporter.username = "rf_judge_reporter";
  const reporting = { EVALUATION_DATABASE_URL: reporter.href, EVALUATION_TENANT_ID: randomUUID() };
  expect(() => runtimeConfig({ ...demo, ...reporting })).not.toThrow();
  expect(() => runtimeConfig({ ...demo, ...reporting, EVALUATION_DATABASE_URL: url.href })).toThrow();
  target.username = "rf_judge_worker";
  const worker = { ...demo, RF_RUNTIME: "hosted-demo-worker", DATABASE_URL: target.href };
  expect(runtimeConfig(worker).ai).toBe(true);
  expect(() => runtimeConfig({ ...worker, ...reporting })).toThrow();
  expect(() => runtimeConfig({ ...demo, DATABASE_URL: target.href })).toThrow();
});
it("uses the same local database and reporting view inputs in native and Docker workstation mode", () => {
  const local = new URL(url);
  local.hostname = "127.0.0.1";
  local.port = "55472";
  local.username = "rf_app";
  local.pathname = "/rf_app";
  const desktop = {
    ...env,
    RF_RUNTIME: "workstation",
    APP_BASE_URL: "http://127.0.0.1:3215",
    DATABASE_URL: local.href,
    ENABLE_SANDBOX_DESK: "true",
  };
  const docker = { ...desktop, RF_WORKSTATION_DOCKER: "1" };
  expect(runtimeConfig(desktop).database.connectionString).toBe(local.href);
  const container = new URL(runtimeConfig(docker).database.connectionString!);
  expect(container.hostname).toBe("host.docker.internal");
  expect(container.pathname).toBe(local.pathname);
  expect(container.username).toBe(local.username);
  const reporting = new URL("rf_eval", local);
  expect(new URL(databaseOptions(reporting.href, docker, true).connectionString!).pathname).toBe("/rf_eval");
  for (const override of [
    { DATABASE_URL: reporting.href },
    { DATABASE_URL: url.href },
    { APP_BASE_URL: "https://example.invalid" },
    { ENABLE_SANDBOX_DESK: "false" },
    { RF_WORKSTATION_DOCKER: "true" },
    { RF_RUNTIME: "hosted" },
    { EVALUATION_DATABASE_URL: reporting.href },
  ]) expect(() => runtimeConfig({ ...desktop, ...override })).toThrow();
  const fixture = { ...desktop, TMS_API_KEY: workstationFixtureKey, AI_PROVIDER: "local" };
  expect(runtimeConfig(fixture).ai).toBe(true);
  for (const override of [{ ENABLE_EVAL_API: "true" }, { WORKER_POLLING: "true" }, { AI_PROVIDER: "" }])
    expect(() => runtimeConfig({ ...fixture, ...override })).toThrow();
  expect(() => runtimeConfig({ ...env, TMS_API_KEY: workstationFixtureKey })).toThrow();
});
it("isolates the validation cluster and prevents provider egress before dispatch", async () => {
  const local = {
    ...env,
    RF_RUNTIME: "validation",
    APP_BASE_URL: "http://127.0.0.1:3000",
  };
  expect(() => runtimeConfig(local)).toThrow();
  const transport = vi.fn();
  vi.stubEnv("RF_RUNTIME", "validation");
  try {
    await expect(
      new Tms(
        randomUUID(),
        { reserve: async () => 0, pause: async () => {} },
        transport,
      ).shipment("example"),
    ).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
