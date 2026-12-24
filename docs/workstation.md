# Run RescueFlow AI on this workstation

Native and Docker use the same Next.js application, worker, `.env.local`, `rf_app` records, and `rf_eval` reporting view. Use `http://127.0.0.1:3215` for either launch method. Windows PostgreSQL remains on `127.0.0.1:55472`. Docker Desktop reaches it via `host.docker.internal` using the existing application login. The protected staff gateway is still required in hosted mode. The login-free workstation desk requires the operator sandbox flag, loopback HTTP, and the designated local database.

## Switch execution methods

Keep PostgreSQL running. Use the existing `.env.local` with the `rf_app` URL, application secrets, sandbox tenant credential, and `ENABLE_SANDBOX_DESK=true`. Keep `WORKER_POLLING=false` unless you intend to ingest from the sandbox. Stopping polling leaves previously queued actions subject to their normal worker rules.

For the existing pilot tenant, generate the shared cohort settings before startup:

```powershell
node --env-file=.env.local scripts/audit-ndr.mjs --configure-workstation
```

This reads the pilot and sandbox journal files locally and writes only the ignored `.env.workstation-cohorts`. The app uses it only for the matching tenant. Overview and Analytics open on the audited pilot cohort. Select **Recorded sandbox checks** under **Filters** to review the six extra cases. Shipments and Inbox keep the separate selection and still show subsequent operational records. The pilot cutoff uses the stored import time at microsecond precision, so a later operational import does not silently change that cohort. Preserve the file if a later audit finds additional operational records and cannot re-establish the pilot boundary from the current total.

Overview displays operational KPIs and items needing review. Analytics displays detailed trends and recovery metrics for the same cohort and remains available to signed-in staff where workstation mode is disabled.

**Native, from PowerShell**

```powershell
docker compose -f compose.workstation.yaml stop web worker
npm.cmd ci
npm.cmd run build:release
npm.cmd run workstation:web
```

In a second terminal run `npm.cmd run workstation:worker`. Stop the native web and worker with Ctrl+C in their respective terminals before starting Compose. The worker drains admitted work before exiting. If PostgreSQL is stopped on an already prepared checkout, start the existing cluster with `npm.cmd run local:db -- --workstation`. That setup preserves existing tables and data and creates missing local objects only.

**Docker Desktop, from PowerShell**

```powershell
docker compose -f compose.workstation.yaml build web
docker compose -f compose.workstation.yaml up -d --no-build --wait web worker
docker compose -f compose.workstation.yaml ps
```

Use `docker compose -f compose.workstation.yaml stop web worker` before returning to native execution. The PostgreSQL session lock rejects a second app worker for `rf_app` across launch methods. If an older worker predating the lock is still running, stop it manually before switching. Set `RESCUE_WORKSTATION_PORT` to the same value in the shell used for both methods if 3215 is occupied. The separate `compose.yaml` remains a disposable validation profile and uses its own original volume. The workstation Compose file starts only web and worker and has no migration job or PostgreSQL volume.

`docker compose -f compose.workstation.yaml ps` identifies the current stack. On Windows, Docker Desktop's `com.docker.backend` owns 3215 while that stack publishes the port. If native startup says the port is occupied, stop the workstation web container with Compose. If Compose reports a bind error, stop the native web process with Ctrl+C in the terminal that started it. The older validation stack uses 3000 and its own volume. Use `docker compose -f compose.yaml stop web worker db` only if you intend to stop that older stack. `stop` preserves volumes.

Run `npm.cmd run test:workstation` after either startup for the same browser and boundary checks. Run the existing isolated browser and database suites for customer mutations, handoff, migration and tenant isolation. Shared-workstation browser checks avoid sending messages, redeeming invitations, and changing shipments on existing records.

## Fresh synthetic workstation

On a fresh checkout, install Node 24 and PostgreSQL 17. Set `PG_BIN` to the directory containing `initdb`, `pg_ctl`, and the other PostgreSQL executables. Run `npm.cmd ci`, `npm.cmd run local:db -- --workstation`, then `npm.cmd run build:release`. In the newly created `.env.local`, set `ENABLE_SANDBOX_DESK=true`, `AI_PROVIDER=local`, `ENABLE_EVAL_API=false`, `WORKER_POLLING=false`, and `TMS_API_KEY=rescueflow-workstation-fixtures-v1`. That marker is a versioned synthetic transport selection. It is not an API credential.

Run `npm.cmd run workstation:seed` before starting the native services. For Docker, build the web image and run `docker compose -f compose.workstation.yaml run --rm --no-deps web node --conditions=react-server scripts/seed-workstation.mjs` before `up`. Both commands seed the same database. The initializer refuses databases with shipments from another tenant, and repeated initialization keeps the same fixture records. The synthetic scenarios reuse the existing reattempt, address, prepaid, multilingual, and return cases and the existing simulated receipt contract. External TMS, paid inference, and machine evaluator calls are disabled for this fixture key. A fresh `rf_eval` has no historical results. The 27 private runs remain in the original database, with provenance intact.

## Submission and hosted deployment

- Review the exact tracked snapshot, including the in-progress changes that predate this work. Include the lockfile, Dockerfile, Compose and npm launch files, checked-in SQL, and synthetic fixture source. Keep `.env.local`, the Windows database directory, Docker volumes, private artifacts, raw pilot inputs and transcripts out of Git and the image. Rehearse `npm ci`, the build, migration checks, and both startup paths from the approved snapshot before pushing.
- AWS Amplify Gen 3 supports the project's Next.js 16.5.3 and Node 24. Use the documented Next adapter with output `.amplify` to deploy the same web source from an approved GitHub branch. Older Amplify Hosting documents Next.js support through 15. [Compatibility](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 Next.js setup](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started-next.html)
- Provision dedicated private PostgreSQL for a hosted release, a one-off migration task, and a continuous worker such as ECS/Fargate. Configure the Amplify private-network connector and runtime secrets. Hosted Ops keeps its HTTPS identity gateway. Amplify does not run the workstation Compose file. The existing evaluator HTTP and job budgets exceed Amplify's documented compute limit, so rehearse supported budgets or keep the synchronous evaluator on container-based web compute. [Network connector](https://docs.aws.amazon.com/amplify/latest/userguide/customize-your-app-vpc.html) · [Compute limits](https://docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html) · [Hosted runbook](deployment.md)
- A public login-free link needs a separately approved public data and access policy using synthetic data. The workstation URL grants access to authorized local records and must stay on loopback. No public endpoint or cloud resource is created by these commands.

## Reference for this change

| Files | Purpose |
|---|---|
| `compose.workstation.yaml`, `scripts/workstation.mjs`, `package.json`, `.env.example` | Launch the same application and worker from native npm or Docker. |
| `src/lib/config/runtime.ts`, `src/lib/db/store.ts`, `scripts/start-web.mjs`, `scripts/check-service.mjs`, `scripts/migrate.mjs`, `src/app/api/health/ready/route.ts` | Restrict the shared PostgreSQL connection to this workstation, translate the Docker hostname, and distinguish native schema readiness from hosted migration tracking. |
| `src/lib/jobs/worker.ts` | Hold the PostgreSQL advisory lock when processing the shared queue. |
| `src/app/api/ops/route.ts`, `src/app/api/customer/route.ts`, `src/lib/ops/http.ts`, `src/app/ops/[[...path]]/page.tsx`, `src/app/ops/console.tsx`, `src/app/ops/shared.ts`, `src/app/ops/summary.tsx`, `src/app/ops/evaluation.tsx` | Reuse the local sandbox permissions, show Analytics and System navigation, and display the existing evaluation history and provider context. |
| `scripts/local-db.mjs`, `scripts/seed-workstation.mjs`, `scripts/synthetic-receipt.mjs`, `src/lib/tms/synthetic.ts`, `.dockerignore`, `Dockerfile` | Prepare missing local schema objects and package an idempotent fixture seed and shared simulated receipts. |
| `src/lib/ai/local.ts`, `tests/unit/runtime.test.ts`, `tests/postgres/deployment.test.ts`, `tests/customer/ops.spec.ts`, `tests/workstation/parity.spec.ts`, `playwright.workstation.config.ts` | Fix the contextual refusal regression, isolate deployment test settings, and verify browser and runtime parity. |
| `README.md`, `docs/workstation.md`, `docs/project-status.md`, `docs/traceability-matrix.md`, `docs/test-report.md`, `docs/decisions.md`, `docs/ai-usage-log.md` | Document startup, switching, verification, and hosted release decisions. |
