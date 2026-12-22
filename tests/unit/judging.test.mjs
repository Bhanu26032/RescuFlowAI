import { it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { preflight } from "../../scripts/check-judging.mjs";
import { migrations } from "../../dist/config/runtime.js";
const env = {
  RF_RUNTIME: "hosted",
  NODE_ENV: "production",
  APP_BASE_URL: "https://app.example.invalid",
  TMS_BASE_URL: "https://d2fx6o52qv8n2b.cloudfront.net",
  DATABASE_URL:
    "postgresql://user:" + randomUUID() + "@db.example.invalid/production",
  TMS_API_KEY: randomUUID(),
  APP_ENCRYPTION_KEY: randomUUID(),
  SESSION_SECRET: randomUUID(),
  ENABLE_EVAL_API: "true",
  AI_PROVIDER: "openai",
  OPENAI_API_KEY: randomUUID(),
  OPENAI_MODEL: "model",
};
function dependencies(failure) {
  const request = vi.fn(async (url, options) => {
    const path = url.pathname;
    if (path.includes("/eval/")) {
      expect(options.body).toBe("{}");
      expect(options.method).toBe("POST");
      return Response.json(
        { error: "invalid" },
        { status: failure === path ? 404 : 400 },
      );
    }
    return path.endsWith("live")
      ? Response.json({ live: failure !== "live" })
      : Response.json({
          ready: failure !== "database",
          ai: failure === "provider" ? "unavailable" : "configured",
        });
  });
  const connect = () => ({
    query: async (sql) => ({
      rows: [
        sql.includes("array_agg")
          ? {
              names: failure === "migration" ? [] : migrations,
              relations: failure === "schema" ? 22 : 23,
            }
          : { ok: failure !== "worker" },
      ],
    }),
    end: async () => {},
  });
  return [request, connect];
}
it("probes only infrastructure and empty evaluator inputs", async () => {
  const deps = dependencies();
  expect(await preflight(env, ...deps)).toMatchObject({
    inference: "untested",
    configured: true,
  });
  expect(deps[0]).toHaveBeenCalledTimes(4);
});
it.each([
  "worker",
  "migration",
  "schema",
  "live",
  "database",
  "provider",
  "/api/eval/conversations",
  "/api/eval/conversations/invalid/messages",
])("rejects missing readiness for %s", async (stage) => {
  await expect(preflight(env, ...dependencies(stage))).rejects.toThrow();
});
it("fails before HTTP for unsafe configuration", async () => {
  for (const override of [
    { ENABLE_EVAL_API: "false" },
    { TMS_API_KEY: "" },
    { OPENAI_MODEL: "" },
    { NODE_ENV: "development" },
    { APP_BASE_URL: "http://localhost" },
    { RF_DEMO: "1" },
    { WORKER_POLLING: "invalid" },
    { RESCUE_FIXTURE_SEED: "test" },
    { EVAL_JOB_MS: "120000" },
  ]) {
    const deps = dependencies();
    await expect(preflight({ ...env, ...override }, ...deps)).rejects.toThrow();
    expect(deps[0]).not.toHaveBeenCalled();
  }
});

it("verifies a real local inference probe without remote provider keys", async () => {
  const local = {
    ...env,
    AI_PROVIDER: "local",
    OPENAI_API_KEY: "",
    OPENAI_MODEL: "",
  };
  expect(await preflight(local, ...dependencies())).toMatchObject({
    inference: "local probe passed",
  });
  await expect(
    preflight({ ...local, AI_MODEL: "wrong" }, ...dependencies()),
  ).rejects.toThrow();
});
