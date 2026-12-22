// One-off bootstrap job with no HTTP exposure. Never upsert an existing login.
import { openDatabase, connectTenant } from "../dist/db/store.js";
import { schemaReady, logEvent } from "../dist/config/runtime.js";
import { insertOperator } from "../dist/conversations/access.js";
process.env.NODE_ENV = "production";
async function bootstrap() {
  const {
    OPERATOR_LOGIN: name,
    OPERATOR_PASSWORD: password,
    OPERATOR_ROLE: role,
  } = process.env;
  delete process.env.OPERATOR_LOGIN;
  delete process.env.OPERATOR_PASSWORD;
  delete process.env.OPERATOR_ROLE;
  if (!name || !password || !role) throw Error();
  const pool = openDatabase();
  try {
    await schemaReady(pool);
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
