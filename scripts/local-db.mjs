import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  existsSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { parseEnv } from "node:util";
import { Client } from "pg";
const base = resolve("private/local-rescue-v1"),
  dir = join(base, "cluster"),
  port = 55472;
const bin =
  process.env.PG_BIN ||
  resolve(
    "private/tools/node_modules/@embedded-postgres/windows-x64/native/bin",
  );
function run(tool, ...args) {
  execFileSync(
    join(bin, tool + (process.platform === "win32" ? ".exe" : "")),
    args,
    { windowsHide: true, stdio: "ignore" },
  );
}
const secret = () => randomBytes(36).toString("hex");
const path = join(base, "owner.json");
const appEnv = resolve(".env.local");

function configureApp() {
  if (existsSync(appEnv)) {
    console.info(".env.local already exists. Existing settings were preserved.");
    return;
  }

  const generated = parseEnv(readFileSync(join(base, "app.env"), "utf8"));
  const sandbox = join(base, "sandbox.env");
  const key = existsSync(sandbox)
    ? parseEnv(readFileSync(sandbox, "utf8")).TMS_API_KEY
    : undefined;
  const settings = {
    DATABASE_URL: generated.DATABASE_URL,
    APP_ENCRYPTION_KEY: generated.APP_ENCRYPTION_KEY,
    SESSION_SECRET: generated.SESSION_SECRET,
    APP_BASE_URL: "http://localhost:3000",
    TMS_BASE_URL: generated.TMS_BASE_URL,
    AI_PROVIDER: "local",
    AI_MODEL: "rescue-tfidf-knn-v1",
    ENABLE_SANDBOX_DESK: "true",
    ENABLE_EVAL_API: "true",
    WORKER_POLLING: "false",
  };
  // These files contain generated single-line values. Reject any value that
  // Node and Next.js could interpret differently when loading .env.local.
  if (
    Object.values(settings).some((value) => !value || !/^[\w.:@/%-]+$/.test(value)) ||
    (key && !/^[-.A-Za-z0-9_]{8,512}$/.test(key))
  ) {
    console.error("Generated settings or private sandbox credential have an unexpected format.");
    process.exitCode = 1;
    return;
  }
  const database = new URL(settings.DATABASE_URL);
  if (
    database.protocol !== "postgresql:" ||
    database.hostname !== "127.0.0.1" ||
    database.port !== String(port) ||
    database.pathname !== "/rf_app" ||
    database.search ||
    database.hash
  ) {
    console.error("The generated database URL does not identify the local rf_app database.");
    process.exitCode = 1;
    return;
  }
  writeFileSync(
    appEnv,
    [...Object.entries(settings), ["TMS_API_KEY", key ?? ""]]
      .map(([name, value]) => name + "=" + value)
      .join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.info(".env.local created from the existing local application settings.");
  if (!key) console.info("Set TMS_API_KEY privately before starting the app.");
}

export async function localDatabase() {
  if (!existsSync(base)) {
    mkdirSync(base, { recursive: true });
    writeFileSync(
      path,
      JSON.stringify({ admin: secret(), app: secret(), demo: secret() }),
      { mode: 0o600, flag: "wx" },
    );
  }
  const creds = JSON.parse(readFileSync(path, "utf8"));
  if (!existsSync(dir)) {
    const file = join(base, "init");
    writeFileSync(file, creds.admin + "\n", { mode: 0o600, flag: "wx" });
    try {
      run(
        "initdb",
        "-D",
        dir,
        "-U",
        "rescue_owner",
        "--auth=scram-sha-256",
        "--pwfile=" + file,
        "--no-locale",
        "-E",
        "UTF8",
      );
    } finally {
      unlinkSync(file);
    }
  }
  let running = true;
  try {
    run("pg_ctl", "-D", dir, "status");
  } catch {
    running = false;
  }
  if (process.argv[2] === "stop") {
    if (running) run("pg_ctl", "-D", dir, "-m", "fast", "-w", "stop");
    console.info("Local RescueFlow cluster stopped");
    return;
  }
  if (!running)
    run(
      "pg_ctl",
      "-D",
      dir,
      "-l",
      join(base, "postgres.log"),
      "-o",
      "-h 127.0.0.1 -p " + port,
      "-w",
      "start",
    );
  const config = {
    host: "127.0.0.1",
    port,
    user: "rescue_owner",
    password: creds.admin,
  };
  const evalPassword = join(base, "evaluation.secret");
  if (!existsSync(evalPassword))
    writeFileSync(evalPassword, secret(), { flag: "wx", mode: 0o600 });
  creds.eval = readFileSync(evalPassword, "utf8");
  const workstation = process.argv[2] === "--workstation";
  for (const kind of workstation ? ["app", "eval"] : ["app", "demo", "eval"]) {
    const database = "rf_" + kind;
    const admin = new Client({ ...config, database: "postgres" });
    await admin.connect();
    try {
      if (
        !(
          await admin.query("SELECT FROM pg_roles WHERE rolname=$1", [database])
        ).rowCount
      )
        await admin.query(
          "CREATE ROLE " + database + " LOGIN PASSWORD '" + creds[kind] + "'",
        );
      if (
        !(
          await admin.query("SELECT FROM pg_database WHERE datname=$1", [
            database,
          ])
        ).rowCount
      )
        await admin.query(
          "CREATE DATABASE " + database + " TEMPLATE template0",
        );
      await admin.query(
        "REVOKE CONNECT ON DATABASE " + database + " FROM PUBLIC",
      );
      await admin.query(
        "GRANT CONNECT ON DATABASE " + database + " TO " + database,
      );
    } finally {
      await admin.end();
    }
    const db = new Client({ ...config, database });
    await db.connect();
    try {
      for (const [file, table] of [
        ["001_tms", "tenants"],
        ["002_conversations_jobs", "conversations"],
        ["003_ai", "ai_usage"],
        ["004_integrity", "evaluator_limits"],
        ["005_operations", "desk_audit"],
        ["006_evaluation", "worker_heartbeats"],
      ]) {
        if (
          !(await db.query("SELECT to_regclass($1) AS t", ["rescue." + table]))
            .rows[0].t
        )
          await db.query(
            readFileSync("supabase/migrations/" + file + ".sql", "utf8"),
          );
      }
      await db.query(
        "GRANT USAGE ON SCHEMA rescue TO " +
          database +
          "; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA rescue TO " +
          database +
          "; GRANT USAGE ON ALL SEQUENCES IN SCHEMA rescue TO " +
          database +
          "; GRANT DELETE ON rescue.evaluator_credentials,rescue.evaluator_limits TO " +
          database,
      );
      await db.query("REVOKE UPDATE ON rescue.desk_audit FROM " + database);
      if (kind === "eval") {
        await db.query(`
          CREATE OR REPLACE VIEW rescue.evaluation_history AS
          SELECT id, started, status, mode,
            CASE WHEN summary IS NOT NULL THEN jsonb_build_object(
              'model', summary->'model', 'split', summary->'split',
              'stats', summary->'stats',
              'reserved', jsonb_build_object('total', summary#>'{reserved,total}',
                'passed', summary#>'{reserved,passed}'),
              'usage', CASE WHEN jsonb_typeof(summary->'usage')='object'
                THEN (summary->'usage')-'calls' END
            ) END AS summary
          FROM rescue.evaluation_runs;
          GRANT CONNECT ON DATABASE rf_eval TO rf_app;
          GRANT USAGE ON SCHEMA rescue TO rf_app;
          GRANT SELECT ON rescue.evaluation_history TO rf_app;
        `);
      }
      const file = join(base, kind + ".env");
      if (!existsSync(file))
        writeFileSync(
          file,
          [
            "DATABASE_URL=postgresql://" +
              database +
              ":" +
              creds[kind] +
              "@127.0.0.1:" +
              port +
              "/" +
              database,
            "APP_ENCRYPTION_KEY=" + secret(),
            "SESSION_SECRET=" + secret(),
            "APP_BASE_URL=http://localhost:3000",
            "TMS_BASE_URL=https://d2fx6o52qv8n2b.cloudfront.net",
            "AI_PROVIDER=local",
            "ENABLE_EVAL_API=false",
            "WORKER_POLLING=false",
            "",
          ].join("\n"),
          { flag: "wx", mode: 0o600 },
        );
      console.info(
        database,
        "tables",
        (
          await db.query(
            "SELECT count(*) FROM pg_tables WHERE schemaname='rescue'",
          )
        ).rows[0].count,
        "PostgreSQL",
        (await db.query("show server_version")).rows[0].server_version,
      );
    } finally {
      await db.end();
    }
  }
  if (workstation || process.argv[2] === "--configure-app") configureApp();
}
await localDatabase().catch(() => {
  console.error(
    "Local database setup failed. Check PG_BIN, cluster log and port 55472.",
  );
  process.exitCode = 1;
});
