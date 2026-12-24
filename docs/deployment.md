# Deployment and recovery runbook

## Isolated hosted judge mode

Use `hosted-demo` for web and `hosted-demo-worker` only for the worker. Use the exact public HTTPS `APP_BASE_URL`, `AI_PROVIDER=local`, the same synthetic transport marker as the workstation fixtures, and both `WORKER_POLLING=false` and `ENABLE_EVAL_API=false`. Use dedicated hosted application and session secrets from the secret store. Keep the application encryption key consistent across the importer, worker, and web service. Only the importer and worker need write access. Both services use verified PostgreSQL TLS.

Run the six numbered migrations against a fresh `rf_judge` database with its separate migration owner. Grant only `CONNECT`, `USAGE` on `rescue`, and `SELECT` on the schema's tables to the `rf_judge_reader` login. Give the worker grants only in `rf_judge` using `rf_judge_worker`. Keep private archives out of both logins' reach. Store the evaluation projection in `rf_judge_reports` and expose `rescue.evaluation_history` through a separate `rf_judge_reporter` login with `SELECT` on that view only. Set `EVALUATION_TENANT_ID` to the initialized pilot tenant for the web service.

Run `node scripts/prepare-judge-pilot.mjs --write` and `node scripts/prepare-judge-evaluation.mjs --write` on the workstation. Keep generated files under the ignored `private/` tree. Run `node --conditions=react-server scripts/load-judge-pilot.mjs <projection-path>` as a one-off job with the isolated worker configuration after migrations. Compare its counts and the evaluation report totals before exposing public access. The loader initializes synthetic conversations without creating invitations and refuses an existing cohort that differs from the projection. Historical private message text and the six sandbox test records remain outside the deployment.

### AWS cost shutdown after judging

In Mumbai (`ap-south-1`), use Resources tagged `Project=RescueFlowHackathon` as the shutdown inventory. Leave the unrelated AWS resources and the `rescuflowai` app intact. Keep the gross-cost `RescueFlow-Hackathon-100` Budget active while resources remain.

1. When judges no longer need the demo, remove the `rescueflow-hackathon-judge` HTTP API in API Gateway and its matching Lambda function. Scale the `rescueflow-hackathon-worker` service in the `rescueflow-hackathon` ECS cluster to zero and wait for all project tasks to stop. Check for standalone import tasks too.
2. Delete NAT gateway `nat-0791bb78b23b526b7`, wait for its deletion, and release the Elastic IP tagged `Name=rescueflow-egress`. The gateway and the public IP accrue charges independently of active traffic. Any remaining unused Amplify connector must be detached before removal.
3. For a temporary pause, stop `rescueflow-hackathon-pg` in RDS. Storage and snapshots remain billable, and RDS automatically restarts stopped instances after seven days. For permanent shutdown, verify a restorable database backup, disable deletion protection, and delete the instance with a final snapshot. Retained snapshots incur storage charges.
4. Remove or expire unused worker images in the `rescueflow-hackathon-worker` ECR repository, unused project Secrets Manager secrets, and `/ecs/rescueflow-hackathon` logs when retention is no longer required. Empty security groups, route tables, subnets, and the VPC can be removed after the connector and NAT network interfaces are gone.

[RDS stop and restart behavior](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html) · [NAT gateway deletion](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-working-with.html) · [Amplify network connector removal](https://docs.aws.amazon.com/amplify/latest/userguide/customize-your-app-vpc.html)

### Amplify Basic HTTPS connection

In Shipments or Inbox, select an approved sandbox shipment and choose **Open customer chat**. The existing one-time invitation opens the selected shipment's chat in a new tab. Returning to Ops reveals that browser session's conversation, decision, timeline and activity counts. The customer, inference, action and scoped operator services are shared with workstation execution. Shipment actions use the simulated transport and are labeled accordingly.

Run `scripts/prepare-hosted-shipment-sessions.cjs` as a private one-off release task with the RDS administrator secret and release settings supplied through the task's existing secret injection. Set Lambda's `JUDGE_CHAT_DATABASE_URL` to the `rf_judge_chat` login on the existing `rf_judge` database. PostgreSQL row-level security restricts the login to the session tenant, where each conversation links to an approved historical shipment. The archived pilot rows, six recorded sandbox checks, and reporting database retain their existing access boundaries. Amplify only holds the server-to-server bridge credential.

On Amplify Basic, direct VPC attachment is unavailable. The production Next.js API forwards the same-origin read-only Ops and readiness requests to `rescueflow-hackathon-judge` through API Gateway. Lambda uses the shared application handlers and the existing private RDS instance. It connects with the dedicated PostgreSQL reader and reporting roles. The public API checks the browser Origin and forwards only view requests. API Gateway applies a request-rate limit and the Lambda verifies the server-only bridge credential before accessing PostgreSQL.

Set the server-only `JUDGE_BRIDGE_URL` and `JUDGE_BRIDGE_KEY` in Amplify. Keep database connection credentials in the VPC-side function configuration. The original case files and encrypted backups remain private. Public evaluation uses the stored reporting projection of 27 runs.

Official sandbox tests use the existing Lambda's private `POST /official-start` invocation event. Invoke it directly with AWS IAM permission and the server bridge credential. Keep this event out of API Gateway and Amplify. Supply a case ID for the approved brand and reason, a durable request UUID, and optionally the organizer-approved `sandboxAwb` from a fresh synthetic NDR. The supplied AWB must be open, under 24 hours old and outside the historical project cohort. Keep `JUDGE_OFFICIAL_TMS_KEY` and the complete `JUDGE_OFFICIAL_STOP_DIGESTS` list in the Lambda configuration. STOP digests are HMAC-SHA256 values under the application encryption key over `official-stop:` followed by the normalized phone. Derive them from trusted STOP records without printing or transferring phone numbers. The authenticated sandbox record must have an unsuppressed synthetic contact, match the selected brand and reason, and explicitly report that it has not opted out. Exchange the returned one-use invitation in the public site's customer chat. The transport permits reads and the shared brand policy's actions for that AWB. STOP remains available, and pincode serviceability is enabled only when the brand permits address changes.

The live deployment uses 512 MiB ARM Lambda and an API Gateway limit of eight requests per second with a burst of 20. The public site stays on Amplify Basic. The Mumbai list-rate estimate is USD 71.22 for a 730-hour month, or approximately USD 90 from provisioning through January 31, before tax. This includes 100,000 monthly bridge calls at 250 ms each, one worker, RDS storage and compute, NAT, one public IPv4 address, and modest registry, secret, log and traffic usage. It is an estimate before credits or free allowances. AWS Budget alerts remain at USD 65, 80, 90 and 100 through January 31.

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
5. Bootstrap each authorized operator once through `npm run operator:create` in a private one-off job with the runtime settings and three OPERATOR_ variables. Give each gateway identity its own mapped login and least-privileged role. The existing bootstrap requires an independent random password. In hosted Ops the gateway supplies identity, and password login and logout commands are disabled. Remove bootstrap secrets after provisioning. A disabled or missing operator cannot use the desk.
6. Run `npm run start:web` on a private origin behind the trusted HTTPS gateway. Use your existing identity provider or private access service for `/`, `/ops` and `/api/ops`. Strip incoming `x-rescue-operator` and `x-rescue-proxy-key` headers. After successful staff authentication, insert a provisioned lowercase operator login as `x-rescue-operator` and the 64-hex `OPS_PROXY_SECRET` as `x-rescue-proxy-key` on the upstream server request to `/api/ops`. Inject the same secret into the web runtime only. The worker does not need it. The public client must never receive it. Restrict inbound access to the web origin to the gateway. Preserve the browser Origin and same-origin custom header. Leave scoped `/chat` and `/api/customer` independent of staff authorization. Apply the evaluation flag to `/api/eval` without a staff-login redirect. Disable body, authorization, proxy proof, cookie, invitation and evaluator capability path logging. Disable authenticated caching and set the upstream timeout above EVAL_HTTP_MS. Verify unsigned and spoofed Desk requests are rejected before exposure.
7. Before starting a worker review pending actions and billing authorization. Run `node --conditions=react-server scripts/start-worker.mjs` (npm run start:worker) with no public port. Supervise continuously. WORKER_POLLING=false prevents feed scheduling only. Existing jobs can still incur writes and costs. To enable later, authorize the target tenant and backlog, configure the provider, set WORKER_POLLING=true on the worker and restart. Monitor feed lag, quota and failed jobs. See [worker](worker.md) and [external gates](external-verification.md).

### Manual production Compose release

After hosting approval, use a supervised Docker host with an HTTPS staff gateway and externally managed persistent PostgreSQL. [Production Compose](../compose.production.yaml) uses an egress-capable network for the official TMS and database. Keep the database private and require verified TLS. The local `compose.yaml` remains an isolated validation stack. Follow the [configuration matrix](environment.md) when preparing these ignored runtime files:

- `.env.release-runtime` supplies the public HTTPS `APP_BASE_URL`, runtime `DATABASE_URL`, `DB_CA_PEM` if required, the existing sandbox `TMS_API_KEY`, official `TMS_BASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_SECRET`, `AI_PROVIDER=local` and `AI_MODEL=rescue-tfidf-knn-v1`.
- `.env.release-migrate` supplies `MIGRATION_DATABASE_URL` for the authorized schema owner, `DB_RUNTIME_ROLE` and `DB_CA_PEM` if required. Keep the migration connection separate from the app role.
- `.env.release-web` supplies `OPS_PROXY_SECRET` shared privately with the trusted gateway. Use `OPS_SANDBOX_CHECK_IDS` for the existing sandbox cohort and the optional reporting URL and matching tenant only for an authorized reporting database.
- `.env.release-operator` supplies `OPERATOR_LOGIN`, `OPERATOR_PASSWORD` and `OPERATOR_ROLE` for each approved staff identity. This job also reads the shared runtime file.

Run in PowerShell from the reviewed checkout against the approved Docker host. Compose enables the evaluator on `web` and disables the local sandbox desk. Set `$env:RESCUE_WORKER_POLLING = 'true'` before starting or recreating `worker` only after approving the tenant and backlog. With polling paused, workers still process eligible queued jobs. Both long-lived services check schema at startup, restart after process failures, and use readiness probes. Monitor unhealthy states separately.

```powershell
docker version
docker compose version
$release = @('compose', '-f', 'compose.production.yaml')
docker @release --profile migration config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Production Compose configuration is invalid' }
docker @release build web
if ($LASTEXITCODE -ne 0) { throw 'Production image build failed' }
docker @release run --rm --no-deps migrate
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Review the migration before starting services.' }
# Run only when provisioning an approved staff mapping with its operator env file.
# docker @release run --rm --no-deps operator
docker @release up -d --no-build --wait --wait-timeout 120 web worker
docker @release ps
docker @release exec -T web node scripts/check-service.mjs web
docker @release exec -T worker node scripts/check-service.mjs worker
# After the HTTPS gateway and staff controls are configured:
# docker @release exec -T web node scripts/check-judging.mjs
# To stop services without changing the persistent database:
# docker @release stop web worker
```

Configure the trusted gateway on the Docker host to proxy to `127.0.0.1:3000` as described in step 6. With a clean incognito session, open `https://<approved-host>/api/health/ready`, verify a fresh privately supplied `/chat` invitation loads without staff credentials, and confirm Ops requires an authorized gateway session. Test a provisioned staff identity separately and confirm both evaluator routes are available without staff login. The judging command checks the route gates with empty requests. Use the [controlled walkthrough](manual-evaluation.md) for any separately approved synthetic evaluator write test.

Assign an availability owner and monitor HTTPS, readiness, worker heartbeat, storage and backup recovery through 31 January 2027. Keep the worker, database and web host on an always-on plan. Confirm recurring compute, database, storage, backup and network costs with the approved host before provisioning. Zero local inference spend does not pay for this infrastructure. No live hostname or hosting costs were verified during this review.

To generate the gateway proof locally without printing it, run this once in the checkout and transfer it directly into the approved secret store. The file is ignored. Rotate the web and gateway values together.

```powershell
node -e "require('node:fs').writeFileSync('.env.ops-proxy','OPS_PROXY_SECRET='+require('node:crypto').randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:384})"
```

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

## 9D Amplify feasibility review

Reviewed the new Amplify service documentation. Confirm product generation and region before deciding. The [SSR compatibility table](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-supported-features.html) recommends Next.js 16.2 or newer and specifies Node 24. The current project uses Next.js 16.5.3 and Node 24. [Hosting compute quotas](https://docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html) list 2048 MB memory, a 60-second invocation limit and 512 MB per compute package. The application’s .next/server directory is only a partial measurement. Verify the full adapter package including dependencies at rehearsal.

The current default 95 s HTTP and 65 s job limits exceed the hosting request limit. For rehearsal try EVAL_HTTP_MS=52000 and EVAL_JOB_MS=40000. Exercise throttling and cold starts before accepting the result. The HTTP timer does not cancel every in-flight mutation. Check durable state after a timeout. Do not automatically submit a second booking. A new worker process rebuilds the classifier at first use. No model volume is needed.

[Amplify PostgreSQL differences](https://docs.aws.amazon.com/amplify/latest/userguide/backend-postgres.html) documents PostgreSQL 17. Validate schema privileges, role creation, migration locking, pool behavior, encryption and a database restore before adoption. Keep rescue tables private and avoid exposing a generated data API. Use a small server pool and limit replicas. Keep keys in protected runtime configuration, never in NEXT_PUBLIC or generated static assets. The local Docker validation stack cannot be uploaded as an Amplify web server.

Use a separately supervised worker. A private scheduler may instead invoke npm run worker:once with a managed production environment. The CLI caps new claims at ten and stops admitting jobs after 20 s. Existing claims finish normally. Provision enough time for outstanding TMS operations and a private service identity. No public job route exists. A minute scheduler alone cannot maintain the current 45 s heartbeat, so retain a continuous worker for judging unless a measured scheduler meets readiness. Scheduled database activity can also prevent idle savings.

[Amplify pricing and pauses](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html) lists Basic at USD 0 with 400 GB-hours compute memory, 100 backend BCU-hours and up to 1 GiB per branch. Idle backends can sleep after five minutes and pause after seven inactive days. Exceeding allowances can interrupt service. A continuous 1 BCU over 40 days would use 960 BCU-hours, far above the monthly Basic allowance. This is a planning example, not measured utilization. The [AWS account plan](https://docs.aws.amazon.com/us_en/awsaccountbilling/latest/aboutv2/free-tier-plans.html) has separate six-month and credit limits. Neither an unspent balance nor an account expiry date guarantees uninterrupted uptime. The reported account balance and expiry were not accessed. Verify projected traffic, worker hosting, database activity, region, storage, egress, alarms and policy through 31 January 2027 before committing. No evidence supports a guaranteed USD 10–15 total. Keep overage disabled. No deployment or AWS operation was performed.
