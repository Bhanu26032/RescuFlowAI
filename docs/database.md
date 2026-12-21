# PostgreSQL setup

## Disposable integration tests

Use Node 24, npm ci and PostgreSQL 17 server binaries (initdb and pg_ctl). The Windows test run used the following local tools under the ignored private directory.

```powershell
npm install --prefix private/tools --ignore-scripts --no-fund @embedded-postgres/windows-x64@17.12.0-beta.19
npm run test:db
```

Alternatively set PG_BIN to the absolute PostgreSQL bin directory. Run as an ordinary user. scripts/test-db.mjs initializes a fresh cluster with a random password in private/test-*, listens only on loopback, applies 001 through Vitest and stops the server in finally. No application URL is used. The stopped clusters contain synthetic test data and remain ignored for inspection. The test suite uses a privileged disposable role for schema creation and deliberate transaction failure. Never run these tests against shared data.

## Application database (pending)

1. Provision an empty PostgreSQL 17 database under your control. Use TLS for remote connections. Do not expose the rescue schema through Supabase's Data API.
2. As a migration owner connect with psql using an approved connection profile. From the project root run `psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/001_tms.sql` with PGHOST, PGPORT, PGUSER and PGDATABASE configured and credentials supplied privately. This initial migration creates the schema once in a transaction. Record its version before any subsequent migrations.
3. Give a dedicated backend role CONNECT, USAGE on rescue, SELECT/INSERT/UPDATE on its tables and USAGE on its sequences. Do not grant client or anonymous roles access. PostgreSQL tenant checks currently rely on scoped SQL and composite foreign keys. Review role restrictions and RLS before production.
4. Set DATABASE_URL, TMS_BASE_URL, TMS_API_KEY, APP_ENCRYPTION_KEY and SESSION_SECRET in ignored .env.local or the worker's secret manager. Use independent high-entropy secrets of at least 32 characters. Keep the encryption key stable and backed up. Losing it breaks replay and contact suppression. No secrets go into command lines, screenshots or tickets.
5. In a trusted Next server process use openDatabase() and connectTenant(pool) from src/lib/db/store.ts. Reuse the pool. Call store.poll("open") and store.poll("closed") independently from a worker. End the pool when that process exits. No scheduled worker is installed. Do not enable writes until the sandbox contract is confirmed.

An executor receives the bound store. Call submit with an ingested AWB, a durable UUID for a confirmed decision, and a validated action. Persist that UUID in the caller before dispatch. The same UUID must be reused for retries. Review pending() after interruption. Resume expired operations by confirmation. Review uncertain changes with the desk and check the TMS key retention period before replay. A new confirmation is a new decision, never a recovery strategy.

Timestamps are timestamptz instants. Display timezone depends on the session. Scheduling validation uses Asia/Kolkata explicitly. The migration stores contact HMACs and encrypted action payloads. The broader customer profile, conversation tables, job scheduler and key rotation workflow remain future work.
