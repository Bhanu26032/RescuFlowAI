# Deployment and recovery runbook

**Milestone 9A prepares a release. Public deployment requires separate approval.** Use an always-on container platform with separate web and background services, or a supervised Linux VM with two processes. A request-only function cannot own this worker. Use private PostgreSQL, stable DNS, TLS termination, restricted outbound HTTPS, a secret store, encrypted backups, alerts and independent restart policies. Verify costs and availability through 31 January 2027 before choosing a host.

## Build and validate

Use a clean checkout with Node 24 and npm 11. Run `npm ci`, `npm run build:release` then `npm run test:deploy` with PG_BIN pointing to native PostgreSQL 17 binaries as a non-root user. This last command uses a private disposable cluster and the compiled services. Do not mount local environment files or databases in a release. The image uses lockfile installation, pruned dependencies, built assets, compiled worker, selected scripts and six SQL files. No pilot, answers, launcher or evaluation runner is required. The shared non-root image has separate commands below.

On a Docker host, generate four independent validation values once in a private ignored file. Preserve them for that volume. From PowerShell on a clean checkout run

```powershell
node -e "require('fs').writeFileSync('.env.validation',['DB_PASSWORD','KEY','SESSION','TMS'].map(k=>'VALIDATION_'+k+'='+require('crypto').randomBytes(32).toString('hex')).join('\n'),{flag:'wx',mode:384})"
docker compose --env-file .env.validation config --quiet
docker compose --env-file .env.validation up --build -d
docker compose --env-file .env.validation ps -a
docker compose --env-file .env.validation exec web node scripts/check-service.mjs web
docker compose --env-file .env.validation exec worker node scripts/check-service.mjs worker
docker compose --env-file .env.validation restart worker
docker compose --env-file .env.validation down
```

Wait for migration exit 0 and both services healthy. Recheck after restart before stopping. Visit http://127.0.0.1:3000/api/health/ready locally. The internal network, local port mapping, validation-only database and transport guard isolate this rehearsal. Compose uses the disposable DB owner for simplicity. Never expose this stack, reuse validation credentials, print interpolated config or use production data. The native deployment suite exercises a separate runtime role.

## Hosted release sequence

1. Build from the reviewed commit, e.g. `docker build -t rescueflow:reviewed .`. Inspect the context, resulting layers and static bundle privately before any registry upload. Pin the reviewed image digest and keep the previous one. For a native release carry .next, dist, production node_modules, next.config.mjs, package.json, selected startup scripts and supabase/migrations. No TypeScript runner or Windows utility is required at runtime.
2. Follow the [configuration matrix](environment.md). Use RF_RUNTIME=hosted and separate empty databases for application and evaluation, separate from all local environments. Never import a demo cluster. Supply percent-encoded credentials with a named DB and verified server hostname in a postgres or postgresql URL. Omit query options except sslmode=verify-full. Private CA certificates may contain real or escaped newlines. Use direct or session-compatible connections for transaction and lock semantics. Check the connection budget across replicas, overlapping releases, two optional reporting connections per web instance, readiness tools and maintenance headroom. Defaults per application pool are eight connections, 3s connection wait, 30s idle, 5s SQL statement and 6s query timeout.
3. Create an owner with schema creation privileges and a distinct login with CONNECT only, no inherited owner privileges, no superuser, role creation or DB creation. Deny unrelated users access. Inject MIGRATION_DATABASE_URL and DB_RUNTIME_ROLE only in the release job with RF_RUNTIME and CA if needed. Run `node scripts/migrate.mjs` (npm run db:migrate). Require exit zero. The job serializes via a transaction advisory lock, checks ordered SHA-256 history and executes pending SQL atomically, grants runtime DML and limits deletes to evaluator cleanup. Audit updates and migration metadata writes are withheld. Check grants on the actual host. Tenant scoping is application-enforced. No row-level security claim.
4. A database with an untracked rescue schema, mismatched history or SQL failure must be investigated offline. Never delete the schema or mark migrations applied by guesswork. The managed database adds deployment_migrations alongside 23 application tables. Only the migration job checks file hashes. Service startup checks migration names and visible tables. No service startup migration, truncate, demo import or operator seed.
5. Inject service settings without owner secrets. When authorized, bootstrap each staff login once with `node --conditions=react-server scripts/create-operator.mjs` (npm run operator:create) in a private one-off job with the runtime configuration and three OPERATOR_ variables. Duplicate logins fail. Remove bootstrap secrets and deliver access privately. Use the least privileged role. Verify login, secure cookies, permissions and revocation on HTTPS. Customer invitations must be generated and delivered privately. No outbound messaging integration is implied.
6. Run `node scripts/start-web.mjs` (npm run start:web) behind a trusted HTTPS proxy. Forward the original origin. Disable body, authorization, cookie, invitation and evaluator capability path logging at all layers. Cap login traffic and body size, disable authenticated caching and set upstream timeout above EVAL_HTTP_MS. Never expose the DB port. Check the exact public origin, CSRF protection and session expiry.
7. Before starting a worker review pending actions and billing authorization. Run `node --conditions=react-server scripts/start-worker.mjs` (npm run start:worker) with no public port. Supervise continuously. WORKER_POLLING=false prevents feed scheduling only. Existing jobs can still incur writes and costs. To enable later, authorize the target tenant and backlog, configure the provider, set WORKER_POLLING=true on the worker and restart. Monitor feed lag, quota and failed jobs. See [worker](worker.md) and [external gates](external-verification.md).

## Health and incidents

- Probe GET /api/health/live for process responsiveness. GET /api/health/ready checks configuration, database and schema. Expect 200 with ready true and AI configured or unavailable. A 503 removes the web replica from service. Match X-Request-Id to the structured web failure stage. AI configured means settings validated only. No probe calls external services.
- Run `npm run check:web` and `npm run check:worker` from their respective containers. Exit 1 indicates failure. Worker probes verify schema and the configured tenant's heartbeat within 45s. Inspect service manager status per replica too. A healthy sibling can mask an individual stalled worker. Long jobs can delay the ten-second loop heartbeat. Alert on repeated failures, stale queue ages and dead jobs. Investigate DB availability, TLS trust, grants, capacity and migration status before restarting. JSON events use component, event, correlation and time. Keep logs private and avoid raw exceptions.
- Drain traffic and send SIGTERM to workers with at least 200s grace. A forced exit leaves leases to expire. Inspect pending and uncertain ledger entries before replay. Keep original idempotency keys and verify remote evidence. Do not clear locks or issue fresh writes to resolve uncertainty. Reconnection and retries do not prove exactly-once behavior at the external service.

## Backup, restore and rollback

Before each change take an encrypted snapshot and confirm point-in-time recovery coverage. Agree recovery objectives and retention with the participant. Keep the corresponding application encryption key in separate protected escrow. For a logical drill use access-controlled libpq service and password files with verified TLS, an encrypted private destination and a fresh disconnected target.

```sh
pg_dump --format=custom --no-owner --no-acl --file=private/release.dump --dbname=service=source
pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname=service=isolated_restore private/release.dump
```

Restore with the owner, reapply reviewed grants via the matching migration job and compare history, counts, suppression, ledger keys, pending jobs and decryptability privately. Keep egress and workers off until remote results since the snapshot are reconciled. Measure restore time and data loss. For rollback drain both services and switch to the previous digest only if its schema check and compatibility pass. Otherwise rehearse a forward repair or recover into a new database, reconcile and cut over together. Preserve the failed database for investigation. No destructive down migration. A hosted recovery drill is still required.

## 9C · judging gate and rollout checks

After building both targets, run `npm run check:judging` in the hosted web image with its normal environment, NODE_ENV=production and ENABLE_EVAL_API=true only for an approved judging window. The gate uses the configured HTTPS origin. It validates Node 24, managed settings, deadlines, provider and TMS configuration, migration names, visible schema, tenant heartbeat, public liveness and readiness and both evaluator handlers. Empty POST bodies encoded as {} must receive 400 invalid. Missing, disabled or redirected routes fail. No customer key or shipment is sent. Polling is reported separately because evaluator requests can process jobs directly. Keep WORKER_POLLING=false until feed access and backlog processing are authorized.

The check cannot prove account access, real inference, writes or competition acceptance. Verify environment ownership, proxy redaction, DNS, worker replica status, clock accuracy, deploy digest and actual provider behavior separately. Generic health intentionally accepts unavailable AI. Follow [local rehearsal](run-and-test.md) and [external gates](external-verification.md).

Review existing brand rows before upgrade. New pilot brands follow the allowlist in src/lib/conversations/policy.ts. New unknown names receive no action permissions. Existing operator choices are preserved. Explicitly disable any existing unreviewed policy before exposure. Do not treat future deployment as authorization for a historical backlog.
