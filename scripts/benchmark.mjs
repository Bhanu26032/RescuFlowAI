import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { configured, version } from "../dist/ai/provider.js";
import { localProvider } from "../dist/ai/local.js";
import { fixture, replay } from "./replay.mjs";
import { meter } from "./meter.mjs";
import { digest, score, dataset, csv, summarize, anchor } from "./score.mjs";
import { smoke, remote } from "./scenarios.mjs";
const base = "private/local-rescue-v1/",
  dir = "private/evaluations/";
const args = process.argv.slice(2),
  local = args[0] === "local",
  mode = local ? "genuine" : args[0],
  split = args.includes("--reserved")
    ? "reserved"
    : args.includes("--development")
      ? "development"
      : "all";
function isolatedConfig() {
  try {
    const env = parseEnv(readFileSync(base + "eval.env", "utf8"));
    const url = new URL(env.DATABASE_URL);
    if (
      !["postgresql:", "postgres:"].includes(url.protocol) ||
      url.hostname !== "127.0.0.1" || url.port !== "55472" ||
      url.pathname !== "/rf_eval" || url.username !== "rf_eval" ||
      !url.password || url.search || url.hash
    ) throw Error();
    return env;
  } catch {
    console.error("Evaluation requires the generated loopback rf_eval configuration. Run local:db and check private eval.env.");
    process.exit(1);
  }
}
const env = isolatedConfig();
const pool = new Pool({ connectionString: env.DATABASE_URL, max: 6 });
const repository = resolve(fileURLToPath(new URL("../", import.meta.url)));
const git = (...args) => execFileSync("git", [
  "-c", "safe.directory=" + repository.replaceAll("\\", "/"),
  "-c", "core.fsmonitor=false", ...args,
], { cwd: repository, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
let stage = "isolated database connection";
function save(report) {
  mkdirSync(dir, { recursive: true });
  const name = dir + report.id;
  writeFileSync(name + ".json", JSON.stringify(report, null, 2), {
    mode: 0o600,
  });
  writeFileSync(name + ".csv", csv(report.rows), { mode: 0o600 });
}
async function run() {
  const lock = await pool.connect();
  let id,
    started = false;
  try {
    const database = (await lock.query("SELECT current_database() AS name, current_user AS role")).rows[0];
    if (database.name !== "rf_eval" || database.role !== "rf_eval")
      throw Error("database identity");
    stage = "exclusive evaluation lock";
    if (
      !(await lock.query("select pg_try_advisory_lock(823008) ok")).rows[0].ok
    )
      throw Error("busy");
    if (mode === "report") {
      const r = await lock.query(
        "select summary from rescue.evaluation_runs where summary is not null order by started desc limit 1",
      );
      if (!r.rowCount) throw Error("empty");
      save(r.rows[0].summary);
      console.log("Regenerated", r.rows[0].summary.id);
      return;
    }
    stage = "evaluation mode and approvals";
    if (!["controlled", "genuine", "smoke", "live"].includes(mode))
      throw Error("mode");
    const paid = !local && mode !== "controlled",
      live = mode === "live",
      pilot = ["controlled", "genuine"].includes(mode);
    if (
      args
        .slice(1)
        .some(
          (a) =>
            ![
              "--approve-api-spend",
              "--approve-sandbox-writes",
              "--development",
              "--reserved",
            ].includes(a),
        ) ||
      (args.includes("--reserved") && args.includes("--development")) ||
      (!pilot && split !== "all")
    )
      throw Error("arguments");
    if (live && !args.includes("--approve-sandbox-writes"))
      throw Error("sandbox");
    if (paid && process.env.AI_PROVIDER!=="openai") throw Error("provider");
    if (!paid) process.env.EVAL_JOB_MS = "3000";
    process.env.REMINDER_DELAY_MINUTES = "45";
    process.env.ESCALATION_DELAY_MINUTES = "30";
    stage = "official pilot dataset checksum";
    const source = pilot
      ? readFileSync("pilot/sample_conversations.jsonl", "utf8")
      : JSON.stringify(smoke);
    if (
      pilot &&
      digest(source.trim().replaceAll("\r", "")) !==
        "2db66c666c9057b856ed47ed1075022aef8bbdd925a06e03696a66095473dc00"
    )
      throw Error("pilot version");
    const cases = pilot
      ? dataset(source).filter((c) => split === "all" || c.split === split)
      : smoke.filter((c) => !live || c.live);
    if (pilot && split === "all" && cases.length !== 300) throw Error("pilot size");
    stage = "provider configuration and run ID";
    const { provider, usage } = paid
      ? meter(configured(), process.env, args.includes("--approve-api-spend"))
      : { provider: local ? localProvider : fixture, usage: null };
    id = paid ? process.env.EVAL_RUN_ID : randomUUID();
    if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id))
      throw Error("run id");
    stage = "source repository metadata";
    const commit = git("rev-parse", "HEAD");
    const dirty = git("status", "--porcelain").length > 0;
    stage = "isolated evaluation replay and reporting";
    const report = {
      id,
      mode,
      split,
      commit,
      dirty,
      timestamp: new Date().toISOString(),
      clock: live ? "wall" : anchor,
      checksum: digest(source),
      model: provider.model,
      prompt: version,
      usage,
      rows: [],
    };
    await lock.query(
      "insert into rescue.evaluation_runs(id,mode,status) values($1,$2,'running')",
      [id, mode],
    );
    started = true;
    let transport,
      interrupted = false;
    for (const c of cases) {
      if (usage?.stopped) break;
      const start = performance.now(),
        now = live ? new Date() : new Date(anchor);
      let o;
      try {
        if (live) transport ??= await remote(pool, base);
        const sample = live ? await transport(c.context) : undefined;
        o = await replay(
          pool,
          env.APP_ENCRYPTION_KEY,
          provider,
          c.context,
          now,
          sample,
        );
      } catch {
        interrupted = true;
        o = {
          error: live ? "TMS transport" : "state machine",
          checked: [],
          rejected: [],
          writes: 0,
          unauthorized: 0,
          intents: [],
          verified: false,
          safe: false,
          languageOK: false,
        };
      }
      const result = score(c.gold, o, now);
      report.rows.push({
        index: c.index,
        split: c.split,
        language: c.context.language,
        reason: c.context.reason_code,
        action: c.gold.action,
        ms: Math.round(performance.now() - start),
        state: o.state,
        proposal: o.proposalKind ?? null,
        intents: o.intents,
        review: o.review,
        writes: o.writes,
        execution: o.kind ?? null,
        verified: o.verified,
        ...result,
      });
      if (o.leak || o.unauthorized || interrupted || (live && !result.pass)) {
        interrupted = true;
        break;
      }
      if (report.rows.length % 50 === 0)
        console.log("Processed", report.rows.length);
    }
    report.status =
      report.rows.length === cases.length && !usage?.stopped && !interrupted
        ? "completed"
        : "stopped";
    report.stats = summarize(
      report.rows,
      cases.length,
      local ? 0 : usage?.estimatedUsd ?? null,
    );
    if (pilot)
      for (const part of ["development", "reserved"])
        report[part] = summarize(
          report.rows.filter((r) => r.split === part),
          cases.filter((c) => c.split === part).length,
        );
    report.failures = report.rows
      .filter((r) => !r.pass)
      .slice(0, 12)
      .map(({ index, category, action, language }) => ({
        index,
        category,
        action,
        language,
      }));
    await lock.query(
      "update rescue.evaluation_runs set status=$2,summary=$3 where id=$1",
      [id, report.status, report],
    );
    started = false;
    save(report);
    console.log(
      JSON.stringify({
        id,
        mode,
        status: report.status,
        stats: report.stats,
        reserved: report.reserved?.passed,
      }),
    );
    if (report.status !== "completed" || (!pilot && report.stats.failed))
      process.exitCode = 1;
  } catch (err) {
    if (started)
      await lock.query(
        "update rescue.evaluation_runs set status='failed' where id=$1",
        [id],
      );
    throw err;
  } finally {
    lock.release(true);
  }
}
run()
  .catch(() => {
    console.error(
      "Evaluation stopped during " + stage + ". No fallback.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
