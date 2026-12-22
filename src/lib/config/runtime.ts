import { randomUUID, createHash } from "node:crypto";
import { Pool, type PoolConfig } from "pg";
import { features, foundation, localEnabled } from "./schema";
import { z } from "zod";

type Env = Record<string, string | undefined>;
const bounded = z.coerce.number().int().min(1).max(40).default(8);
export function databaseOptions(
  url: string,
  env: Env,
  managed: boolean,
): PoolConfig {
  const parsed = new URL(features.db.parse({ DATABASE_URL: url }).DATABASE_URL);
  const options: PoolConfig = {
    connectionString: url,
    max: bounded.parse(env.DB_POOL_MAX),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    query_timeout: 6000,
  };
  if (!managed) return options;
  const validation = env.RF_RUNTIME === "validation";
  const db = decodeURIComponent(parsed.pathname.slice(1));
  if (
    !parsed.username ||
    !parsed.password ||
    !parsed.hostname ||
    parsed.hash ||
    !db ||
    db.includes("/") ||
    [...parsed.searchParams.keys()].some((k) => k !== "sslmode") ||
    parsed.searchParams.getAll("sslmode").some((v) => v !== "verify-full")
  )
    throw Error("database");
  if (validation) {
    if (
      !["127.0.0.1", "db"].includes(parsed.hostname) ||
      db !== "rf_validation" ||
      parsed.search
    )
      throw Error("isolation");
    options.ssl = false;
  } else {
    if (
      env.RF_RUNTIME !== "hosted" ||
      /^(?:rf_(?:app|demo|eval|validation)|.*(?:^|_)test(?:_|$).*)$/i.test(
        db,
      ) ||
      ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)
    )
      throw Error("isolation");
    parsed.search = "";
    options.connectionString = parsed.toString();
    options.ssl = {
      rejectUnauthorized: true,
      ...(env.DB_CA_PEM ? { ca: env.DB_CA_PEM.replaceAll("\\n", "\n") } : {}),
    };
  }
  return options;
}

export function runtimeConfig(env: Env) {
  const config = foundation.parse(env);
  const origin = new URL(config.APP_BASE_URL);
  const local = env.RF_RUNTIME === "validation";
  if (
    !env.APP_BASE_URL ||
    origin.origin !== env.APP_BASE_URL ||
    (local
      ? origin.hostname !== "127.0.0.1" ||
        origin.protocol !== "http:" ||
        config.ENABLE_EVAL_API ||
        config.WORKER_POLLING ||
        !!env.OPENAI_API_KEY
      : origin.protocol !== "https:" ||
        ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
  )
    throw Error("origin");
  if (
    env.OPERATOR_PASSWORD ||
    env.OPERATOR_LOGIN ||
    env.OPERATOR_ROLE ||
    env.RF_BROWSER_TEST ||
    env.RESCUE_TEST_PASSWORD ||
    env.RESCUE_TEST_PORT ||
    env.RESCUE_FIXTURE_SEED ||
    env.EVAL_RUN_ID ||
    env.MIGRATION_DATABASE_URL ||
    env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
  )
    throw Error("isolation");
  features.security.parse(env);
  features.tms.parse(env);
  const database = databaseOptions(
    features.db.parse(env).DATABASE_URL,
    env,
    true,
  );
  const offline = localEnabled(env);
  const ai = offline || !!(env.OPENAI_API_KEY || env.OPENAI_MODEL);
  if (ai && !offline) features.ai.parse(env);
  const prices = [
    env.AI_INPUT_USD_PER_M,
    env.AI_OUTPUT_USD_PER_M,
    env.AI_PRICING_DATE,
  ];
  if (prices.some(Boolean) && (offline || !ai || !prices.every(Boolean)))
    throw Error("pricing");
  if ((config.ENABLE_EVAL_API || config.WORKER_POLLING) && !ai)
    throw Error("provider");
  if (env.EVALUATION_DATABASE_URL || env.EVALUATION_TENANT_ID) {
    if (
      local ||
      !env.EVALUATION_DATABASE_URL ||
      !z.uuid().safeParse(env.EVALUATION_TENANT_ID).success
    )
      throw Error("reporting");
    const report = databaseOptions(env.EVALUATION_DATABASE_URL, env, true);
    const a = new URL(database.connectionString!),
      b = new URL(report.connectionString!);
    if (
      a.hostname === b.hostname &&
      decodeURIComponent(a.pathname) === decodeURIComponent(b.pathname)
    )
      throw Error("reporting");
  }
  return { config, database, ai };
}

export function logEvent(
  event: string,
  correlation = randomUUID(),
  component = "worker",
) {
  console.info(
    JSON.stringify({
      time: new Date().toISOString(),
      component,
      event,
      correlation,
    }),
  );
}

export const migrations = [
  "001_tms",
  "002_conversations_jobs",
  "003_ai",
  "004_integrity",
  "005_operations",
  "006_evaluation",
];
export async function schemaReady(pool: Pool) {
  const result = await pool.query(
    `SELECT array_agg(name ORDER BY name) AS names,
 (SELECT count(*) FROM information_schema.tables WHERE table_schema='rescue' AND table_name=ANY($1::text[])) AS relations
 FROM rescue.deployment_migrations`,
    [
      [
        "tenants",
        "shipments",
        "ndrs",
        "shipment_events",
        "action_ledger",
        "opt_outs",
        "sync_checkpoints",
        "rate_limits",
        "brands",
        "operators",
        "operator_sessions",
        "conversations",
        "messages",
        "conversation_events",
        "confirmations",
        "customer_tokens",
        "evaluator_credentials",
        "scheduled_jobs",
        "ai_usage",
        "evaluator_limits",
        "desk_audit",
        "worker_heartbeats",
        "evaluation_runs",
      ],
    ],
  );
  if (
    result.rows[0].names?.join(",") !== migrations.join(",") ||
    Number(result.rows[0].relations) !== 23
  )
    throw Error("migrations");
}
export async function workerReady(pool: Pool, key: string) {
  return (
    (
      await pool.query(
        `SELECT EXISTS(SELECT 1 FROM rescue.worker_heartbeats h JOIN rescue.tenants t ON t.id=h.tenant_id WHERE t.credential_hash=$1 AND h.seen_at BETWEEN clock_timestamp()-interval '45 seconds' AND clock_timestamp()) ok`,
        [createHash("sha256").update(key.trim()).digest("hex")],
      )
    ).rows[0].ok === true
  );
}
