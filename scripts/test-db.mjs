// Isolated local PostgreSQL. Never use DATABASE_URL for destructive test setup.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, unlinkSync,readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "node:net";

const bin =
  process.env.PG_BIN ||
  resolve(
    "private/tools/node_modules/@embedded-postgres/windows-x64/native/bin",
  );
const run = (tool, ...args) =>
  execFileSync(
    join(bin, tool + (process.platform === "win32" ? ".exe" : "")),
    args,
    { stdio: "inherit", windowsHide: true },
  );
mkdirSync("private", { recursive: true });
const dir = mkdtempSync(resolve("private/test-"));
const pw = join(dir, "init");
const data = join(dir, "data");
const password = randomBytes(32).toString("hex");
writeFileSync(pw, password + "\n", { mode: 0o600 });
try {
  run(
    "initdb",
    "-D",
    data,
    "-U",
    "rescue_test",
    "--auth=scram-sha-256",
    "--pwfile=" + pw,
    "--no-locale",
    "-E",
    "UTF8",
  );
} finally {
  unlinkSync(pw);
}
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const { port } = socket.address();
await new Promise((resolve) => socket.close(resolve));
run(
  "pg_ctl",
  "-D",
  data,
  "-l",
  join(dir, "server.log"),
  "-o",
  "-h 127.0.0.1 -p " + port,
  "-w",
  "start",
);
function suite(file) {
  execFileSync(
    process.execPath,
    ["node_modules/vitest/vitest.mjs", "run", "--exclude", "private/**", file],
    {
      stdio: "inherit",
      windowsHide: true,
      env: {
        ...process.env,
        ALLOW_UNBRANDED:"true",
        OPENAI_API_KEY:"",
        OPENAI_MODEL:"",
        AI_PROVIDER:"", AI_MODEL:"",
        RESCUE_TEST_PORT: String(port),
        RESCUE_TEST_PASSWORD: password,
        RESCUE_FIXTURE_SEED: seed,
        RESCUE_TIMINGS:join(dir,"latency.json"),
      },
    },
  );
}
const seed = randomBytes(32).toString("hex");
try {
  if(process.argv.includes("--deployment")){suite("tests/postgres/deployment.test.ts")}else{
  suite("tests/postgres/ledger.test.ts");
  suite("tests/postgres/conversations.test.ts");
  suite("tests/postgres/agent.test.ts");
  console.log("Desk list timings and plan",readFileSync(join(dir,"latency.json.desk"),"utf8"));
  console.log("Evaluator route timings (ms)",readFileSync(join(dir,"latency.json"),"utf8"));
  // Reopen the same data directory, then run a fresh application process.
  run(
    "pg_ctl",
    "-D",
    data,
    "-l",
    join(dir, "server.log"),
    "-m",
    "fast",
    "-w",
    "restart",
  );
  suite("tests/postgres/restart.test.ts");
  }
} finally {
  run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
}
