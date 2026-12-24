import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Client } from "pg";
import { dataset, digest } from "./score.mjs";

const expectedHash = "1680220df6d1a07415b27e99210f1864b486cbdde5d7f74f1b73819d89527a5e";

async function prepare() {
  const bytes = readFileSync(new URL("../pilot/sample_conversations.jsonl", import.meta.url));
  if (digest(bytes) !== expectedHash || dataset(bytes.toString("utf8")).length !== 300)
    throw Error("official sample provenance differs");
  const { admin } = JSON.parse(readFileSync(new URL("../private/local-rescue-v1/owner.json", import.meta.url), "utf8"));
  const db = new Client({
    host: "127.0.0.1", port: 55472, database: "rf_eval", user: "rescue_owner",
    password: admin, connectionTimeoutMillis: 3000, statement_timeout: 10000,
  });
  try {
    await db.connect();
    await db.query("BEGIN READ ONLY");
    const { rows } = await db.query(`SELECT h.id,h.started,h.mode,h.status,h.summary
      FROM rescue.evaluation_history h JOIN rescue.evaluation_runs r USING(id)
      WHERE h.status='completed' AND r.summary->>'checksum'=$1
      ORDER BY h.started,h.id`, [expectedHash]);
    const genuine = rows.filter((row) => row.mode === "genuine");
    if (rows.length !== 27 || genuine.length !== 7 || genuine.some((row) => row.summary?.stats?.total !== 300) ||
      rows.some((row) => !row.summary || !["controlled", "genuine"].includes(row.mode)))
      throw Error("evaluation archive differs");
    return rows;
  } finally {
    await db.end();
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--write"))
    throw Error("expected --write or no arguments");
  const rows = await prepare();
  if (args[0] === "--write") {
    const directory = new URL("../private/production-snapshot/", import.meta.url);
    mkdirSync(directory, { recursive: true });
    writeFileSync(new URL("judge-evaluation.json", directory), JSON.stringify(rows) + "\n", {
      flag: "wx", mode: 0o600,
    });
  }
  console.info(`Verified ${rows.length} completed evaluation summaries against the official sample digest, including seven full genuine runs.`);
} catch {
  console.error("Evaluation export refused. Check the local reporting view, official sample file, and existing private export.");
  process.exitCode = 1;
}
