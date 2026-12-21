// Isolated local PostgreSQL. Never use DATABASE_URL for destructive test setup.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, unlinkSync } from "node:fs";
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
try {
  execFileSync(
    process.execPath,
    ["node_modules/vitest/vitest.mjs", "run", "tests/postgres"],
    {
      stdio: "inherit",
      windowsHide: true,
      env: {
        ...process.env,
        RESCUE_TEST_PORT: String(port),
        RESCUE_TEST_PASSWORD: password,
      },
    },
  );
} finally {
  run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
}
