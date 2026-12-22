# RescueFlow AI

India AI Open Round 2 · Forward Deployed Engineer, Build track. A local customer chat and backend for multilingual failed-delivery rescue at Dellivery.

## Run locally

Use Node 24 and npm 11. From the project root run `npm ci`, then `npm run dev`. Open http://localhost:3000 and /api/health. To serve an optimized build run `npm run build` then `npm start`. Customer access requires a scoped invitation.

## Operations command center

Open the [staff guide](docs/operations.md) for login, takeover, metrics and limits. The local demo serves /login and /ops on port 3211. Open private/local-rescue-v1/open.html with a browser. Use the separate private desk.json locally. Never publish either file. Run npm run demo:refresh if private links expire.

## Milestone 6 customer demo

See [private chat and demo instructions](docs/customer.md). With PostgreSQL binaries available, run `npm run local:db`, `npm run build` and `npm run demo`. Open the ignored private/local-rescue-v1/open.html launcher. External decisions and TMS responses are simulated only in this separate local process. Browser tests use a separate tenant and ports. Run `npm run test:chat`.

## Environment

Defaults work without a file for the landing page. Copy .env.example to .env.local for overrides. APP_BASE_URL defaults to the local origin. ENABLE_EVAL_API defaults to false and gates both evaluator routes. REMINDER_DELAY_MINUTES (45 after publication), ESCALATION_DELAY_MINUTES (30 after reminder) and POLL_INTERVAL_SECONDS (300) are provisional positive integers.

Leave TMS_BASE_URL at the supplied host. The standalone worker requires TMS_API_KEY, DATABASE_URL (Postgres), APP_ENCRYPTION_KEY and SESSION_SECRET. Generate independent random secrets of at least 32 characters and keep them stable. Never use public environment variables or paste real keys into examples. Set OPENAI_API_KEY and OPENAI_MODEL privately for genuine inference. Review [Milestone 4 agent configuration and verification](docs/agent.md) before enabling the API or worker.

## Milestone 5

Apply migrations 001 through 004 using [database setup](docs/database.md). Run `npm run worker` separately from Next.js. WORKER_CONCURRENCY defaults to 2. WORKER_POLLING defaults to false. Existing actions and opt-outs can still dispatch. Review [worker operation](docs/worker.md) before using a real tenant. The worker parks message jobs until a real generator is supplied.

See [conversation and access rules](docs/conversations.md) for secure operator provisioning. There are no hardcoded judge accounts or public login routes. The backend supports encrypted messages, customer access tokens, human ownership, confirmations, opt-outs, escalation, brand policies and protected evaluator references.

See [backend hardening](docs/hardening.md) for operator services, metrics, evaluator limits and synthetic smoke testing. Leave external integrations disabled without approval.

## Verification and status

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. For browser checks install Chromium with `npx playwright install chromium` or set `$env:BROWSER_CHANNEL="msedge"` in PowerShell with Edge installed. Run `npm run e2e`. Playwright starts a loopback development server on port 3210.

Authorized participants can put ndr_events.jsonl and sample_conversations.jsonl in ignored pilot/ and run `npm run dataset`. Never commit or serve those files.

The landing page, application health, settings, scheduling policy and aggregate inspection work locally. All four migrations, worker and persistence run on disposable PostgreSQL 17.12 in tests. TMS and message generation use synthetic fixtures only in tests. Live TMS verification remains blocked in Codex. The AI engine and evaluator are implemented locally. Genuine model verification, real outreach, hosted database, customer UI, console and deployment remain pending.

See [database setup](docs/database.md) for the separate `npm run test:db` suite, migration and worker calls. The backend requires private database, TMS and security settings. No external service is needed for the landing page. Review [contract assumptions](docs/tms-contract.md) before enabling any live work.

See [discovery](docs/discovery.md), [architecture](ARCHITECTURE.md), [status](docs/project-status.md), [tests](docs/test-report.md), [traceability](docs/traceability-matrix.md) and [submission checklist](docs/compliance.md).

## AI usage log

Milestone 5 - Codex implemented and tested backend hardening. Live verification remains open.

Milestone 4 - Codex implemented the guarded agent, usage tracking, evaluator and isolated verification. See the [log](docs/ai-usage-log.md).

Milestone 3 — Codex implemented and exercised conversation storage, job processing, security boundaries and recovery. [Detailed evidence](docs/test-report.md).

Milestone 2 — Codex implemented the server adapter, SQL migration and executor, ran isolated PostgreSQL tests and simulated TMS failures, and documented limitations. No runtime LLM or live TMS call succeeded.

21 December 2026 — Codex inspected supplied materials, generated the foundation, tests and documentation, analyzed local aggregates and ran verification. Participant review pending. [Detailed log](docs/ai-usage-log.md).

## Milestone 8 local evaluation

Use the [evaluation guide](docs/evaluation.md) for the CLI, [scoring protocol](docs/evaluation-methodology.md) for denominators and [external checks](docs/external-verification.md) for authorization and deployment prerequisites. The latest controlled replay matched 285/300 strict outcomes after Milestone 8.1. Genuine inference, live TMS contracts, delivery outcomes and costs remain unverified. Administrator history is available at /ops/evaluation on the demo server.
