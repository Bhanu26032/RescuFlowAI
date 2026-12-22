# PostgreSQL setup

For managed PostgreSQL use the [separate migration job and restore procedure](deployment.md). Keep the existing local clusters separate.

## Milestone 7

Migration 005_operations.sql adds desk_audit, four supporting indexes plus the audit index, and completed_at on sync_checkpoints with a trigger on page updates. Both persistent databases now have 21 tables. Native Windows PostgreSQL 17.12 was reused without replacing databases. Runtime roles cannot update audit rows. Run npm run local:db to apply missing migrations. See [operations](operations.md).

## Milestone 6

Persistent local cluster on loopback port 55472 uses native PostgreSQL 17.12 under private/local-rescue-v1 with owner-only setup and separate restricted logins for rf_app and rf_demo. Both have migrations 001 through 004 and 20 tables. Run npm run local:db to reopen and npm run local:db -- stop to stop. Keep owner.json and both environment files private and backed up securely. app.env is available for authorized local configuration. Do not overwrite existing settings. Real TMS and AI credentials are absent. Disposable test clusters stay separate. See [demo](customer.md).

## Disposable integration tests

Use Node 24, npm ci and PostgreSQL 17 server binaries (initdb and pg_ctl). The Windows test run used the following local tools under the ignored private directory.

```powershell
npm install --prefix private/tools --ignore-scripts --no-fund @embedded-postgres/windows-x64@17.12.0-beta.19
npm run test:db
```

Alternatively set PG_BIN to the absolute PostgreSQL bin directory. Run as an ordinary user. scripts/test-db.mjs initializes a fresh cluster with a random password in private/test-*, listens only on loopback, applies 001 through Vitest and stops the server in finally. No application URL is used. The stopped clusters contain synthetic test data and remain ignored for inspection. The test suite uses a privileged disposable role for schema creation and deliberate transaction failure. Never run these tests against shared data.

## Application database (pending)

The test harness first runs the original 001 suite. It upgrades the populated database to 002, checks original record counts and tests all four files from scratch on a second empty database. A PostgreSQL restart and fresh Node process verify job and credential recovery. The test role requires local database creation permission. Do not grant that permission to runtime accounts.

1. Provision an empty PostgreSQL 17 database under your control. Use TLS for remote connections. Do not expose the rescue schema through Supabase's Data API.
2. As a migration owner connect with psql using an approved connection profile. From the project root run `psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/001_tms.sql` with PGHOST, PGPORT, PGUSER and PGDATABASE configured and credentials supplied privately. This initial migration creates the schema once in a transaction. Record its version before any subsequent migrations.
3. For both fresh and existing 001 installations, back up first and run `psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/002_conversations_jobs.sql` once as schema owner. This backfills discovery times and initialization jobs for open NDRs. Then run `psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/003_ai.sql` once. This adds encrypted collected fields, an expiration index and ai_usage with a composite conversation reference. Grant runtime insertion on ai_usage. This brings the schema to 19 tables. Next run `psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/004_integrity.sql` as owner after backup. This adds the twentieth table evaluator_limits, two query indexes plus a cleanup index and a ledger update trigger. Grant the evaluator select, insert, update and cleanup privileges on evaluator_limits. Use all four migrations before starting the current worker or evaluator.
4. Set DATABASE_URL, TMS_BASE_URL, TMS_API_KEY, APP_ENCRYPTION_KEY and SESSION_SECRET in ignored .env.local or the worker's secret manager. Use independent high-entropy secrets of at least 32 characters. Keep the encryption key stable and backed up. Losing it breaks replay and contact suppression. No secrets go into command lines, screenshots or tickets.
5. Use separate non-owner backend roles with CONNECT, schema USAGE and only necessary table and sequence privileges. Grant worker read access to its operational rows, insert and update on synchronization, conversation, brand, ledger and job state, insert on event and message tables, sequence USAGE and narrowly scoped deletion of expired evaluator credentials. Account for PostgreSQL locking privileges and the invoker trigger inserting initialization jobs. Restrict operator password and session tables to the authentication service. No runtime role needs schema creation, superuser or access for browsers. Verify deployment-specific grants before release. Tenant isolation uses scoped SQL and composite keys. No RLS policies are installed.
6. In trusted server code reuse openDatabase() and connectTenant(pool). See [worker startup](worker.md). The worker binds one tenant, keeps the pool open across jobs and drains it on shutdown. Do not enable live processing until the contract and backlog are reviewed.

An executor receives the bound store. Call submit with an ingested AWB, a durable UUID for a confirmed decision, and a validated action. Persist that UUID in the caller before dispatch. The same UUID must be reused for retries. Review pending() after interruption. Resume expired operations by confirmation. Review uncertain changes with the desk and check the TMS key retention period before replay. A new confirmation is a new decision, never a recovery strategy.

Timestamps are timestamptz instants. Display timezone depends on the session. Scheduling validation uses Asia/Kolkata explicitly. Messages, event reasons, proposals, actions and recoverable evaluator credentials are encrypted. Authentication digests and operational IDs are queryable. Key rotation and managed backups remain future work. Conversation-bound actions require the job authorization gate. For ambiguous writes use the desk evidence check instead of a standalone ledger replay.

## Migration 006

The persistent rf_app, rf_demo and rf_eval databases each have 23 rescue tables on local PostgreSQL 17.12. Migration 006 adds worker_heartbeats keyed by tenant and evaluation_runs keyed by run UUID. Reports are global within the dedicated rf_eval database. Only one designated tenant may bind it for administrator read access. Use a restricted reporting role when deployed. The runner requires its own writable rf_eval connection. Retain private encryption material across restarts.
