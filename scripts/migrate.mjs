// One explicit release job, never invoked by web or worker startup.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import {
  databaseOptions,
  migrations,
  logEvent,
} from "../dist/config/runtime.js";
const correlation = randomUUID();
async function migrate() {
  if (process.env.RF_RUNTIME === "workstation") throw Error();
  const { MIGRATION_DATABASE_URL: url, DB_RUNTIME_ROLE: role } = process.env;
  if (
    !url ||
    !role ||
    !/^[a-z][a-z0-9_]{0,62}$/.test(role) ||
    role === "public"
  )
    throw Error();
  const connection = databaseOptions(url, process.env, true);
  const db = new Client({
    ...connection,
    statement_timeout: 90000,
    query_timeout: 95000,
  });
  db.on("error", () => logEvent("disconnected", correlation, "migration"));
  try {
    await db.connect();
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout='20s'");
    await db.query("SELECT pg_advisory_xact_lock(824009)");
    const existing = (
      await db.query("SELECT to_regnamespace('rescue') IS NOT NULL AS present")
    ).rows[0].present;
    // Never guess which migrations ran on an unmanaged or restored database.
    const applied = existing
      ? (
          await db.query(
            "SELECT name,digest FROM rescue.deployment_migrations ORDER BY name",
          )
        ).rows
      : [];
    if ((existing && !applied.length) || applied.length > migrations.length)
      throw Error();
    for (const [i, name] of migrations.entries()) {
      const sql = readFileSync(
        new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
        "utf8",
      )
        .replaceAll("\r\n", "\n")
        .trim();
      const digest = createHash("sha256").update(sql).digest("hex");
      if (i < applied.length) {
        if (applied[i].name !== name || applied[i].digest !== digest)
          throw Error();
        continue;
      }
      // Execute the reviewed transaction bodies inside the single locked transaction.
      if (!sql.startsWith("BEGIN;") || !sql.endsWith("COMMIT;")) throw Error();
      await db.query(sql.slice(6, -7));
      if (i === 0)
        await db.query(
          "CREATE TABLE rescue.deployment_migrations(name text PRIMARY KEY,digest text NOT NULL, applied timestamptz DEFAULT now())",
        );
      await db.query(
        "INSERT INTO rescue.deployment_migrations(name,digest) VALUES($1,$2)",
        [name, digest],
      );
    }
    const target = '"' + role + '"';
    if (
      process.env.RF_RUNTIME === "hosted" &&
      !(
        await db.query(
          "SELECT 1 FROM pg_roles WHERE rolname=$1 AND NOT rolsuper AND NOT rolcreaterole AND rolname<>current_user",
          [role],
        )
      ).rowCount
    )
      throw Error();
    await db.query("GRANT USAGE ON SCHEMA rescue TO " + target);
    await db.query(
      "GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA rescue TO " + target,
    );
    await db.query(
      "GRANT USAGE ON ALL SEQUENCES IN SCHEMA rescue TO " + target,
    );
    await db.query(
      "GRANT DELETE ON rescue.evaluator_credentials,rescue.evaluator_limits TO " +
        target,
    );
    await db.query("REVOKE UPDATE ON rescue.desk_audit FROM " + target);
    await db.query(
      "REVOKE UPDATE,INSERT,DELETE ON rescue.deployment_migrations FROM " +
        target,
    );
    await db.query("COMMIT");
    logEvent("schema_current", correlation, "migration");
  } catch {
    await db.query("ROLLBACK").catch(() => {});
    throw Error();
  } finally {
    await db.end();
  }
}
migrate().catch(() => {
  logEvent("migration_failed", correlation, "migration");
  process.exitCode = 1;
});
