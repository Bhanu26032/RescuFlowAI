// One-off bootstrap job with no HTTP exposure. Never upsert an existing login.
import { openDatabase, connectTenant } from "../dist/db/store.js";
import { schemaReady, logEvent } from "../dist/config/runtime.js";
import { insertOperator } from "../dist/conversations/access.js";
async function bootstrap() {
  const args = process.argv.slice(2);
  const local = args.length === 1 && args[0] === "--local";
  if (args.length && !local) throw Error();
  process.env.NODE_ENV = local ? "development" : "production";
  const {
    OPERATOR_LOGIN: name,
    OPERATOR_PASSWORD: password,
    OPERATOR_ROLE: role,
  } = process.env;
  delete process.env.OPERATOR_LOGIN;
  delete process.env.OPERATOR_PASSWORD;
  delete process.env.OPERATOR_ROLE;
  if (!name || !password || !role) throw Error();
  if (
    local &&
    (!["127.0.0.1", "localhost"].includes(
      new URL(process.env.DATABASE_URL).hostname,
    ) ||
      !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(
        process.env.APP_BASE_URL ?? "",
      ))
  )
    throw Error();
  const pool = openDatabase();
  try {
    if (!local) await schemaReady(pool);
    await insertOperator(await connectTenant(pool), name, password, role);
    logEvent("created", undefined, "operator");
  } finally {
    await pool.end();
  }
}
bootstrap().catch(() => {
  logEvent("creation_failed", undefined, "operator");
  process.exitCode = 1;
});
