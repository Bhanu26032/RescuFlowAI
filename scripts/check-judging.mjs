import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import {
  runtimeConfig,
  schemaReady,
  workerReady,
} from "../dist/config/runtime.js";

export async function preflight(
  env,
  request = fetch,
  connect = (options) => new Pool(options),
) {
  const { config, database, ai } = runtimeConfig(env);
  const origin = new URL(config.APP_BASE_URL);
  if (
    process.versions.node.split(".")[0] !== "24" ||
    env.NODE_ENV !== "production" ||
    env.RF_RUNTIME !== "hosted" ||
    !config.ENABLE_EVAL_API ||
    !ai ||
    !origin.hostname.includes(".") ||
    origin.hostname.endsWith(".local") ||
    /^127\./.test(origin.hostname) ||
    origin.hostname === "0.0.0.0" ||
    config.EVAL_HTTP_MS <= config.EVAL_JOB_MS ||
    env.OPENAI_BASE_URL ||
    env.RESCUE_TIMINGS ||
    env.RF_DEMO ||
    env.TMS_API_KEY.trim().match(/\s/)
  )
    throw Error("configuration");
  if (env.AI_PROVIDER === "local") {
    const { classify } = await import("../dist/ai/local.js");
    if (classify("talk agent") !== "human") throw Error("inference");
  }
  const db = connect({ ...database, max: 1 });
  try {
    await schemaReady(db);
    if (!(await workerReady(db, env.TMS_API_KEY))) throw Error("worker");
  } finally {
    await db.end();
  }
  async function check(path, post = false) {
    const res = await request(new URL(path, origin), {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      ...(post
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          }
        : {}),
    });
    if (res.status !== (post ? 400 : 200)) throw Error("route");
    return res.json();
  }
  if ((await check("/api/health/live")).live !== true) throw Error("liveness");
  const ready = await check("/api/health/ready");
  if (ready.ready !== true || ready.ai !== "configured")
    throw Error("readiness");
  for (const path of [
    "/api/eval/conversations",
    "/api/eval/conversations/invalid/messages",
  ]) {
    if ((await check(path, true)).error !== "invalid") throw Error("contract");
  }
  return {
    configured: true,
    workerHeartbeat: true,
    polling: config.WORKER_POLLING,
    providerConnectivity: "untested",
    inference: env.AI_PROVIDER === "local" ? "local probe passed" : "untested",
    tmsWrites: "untested",
    officialEvaluation: "untested",
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(JSON.stringify(await preflight(process.env)));
  } catch {
    console.error(
      "Judging preflight failed. Check production configuration, schema, heartbeat, HTTPS readiness and both evaluator gates.",
    );
    process.exitCode = 1;
  }
}
