import { Pool } from "pg";
if (!process.env.DATABASE_URL) throw Error("Missing database configuration");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query(
    "DELETE FROM rescue.evaluator_limits WHERE started<now()-interval '2 minutes'",
  );
  await pool.query(
    "DELETE FROM rescue.evaluator_credentials WHERE expires<=clock_timestamp()",
  );
} catch {
  console.error("Credential cleanup failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
