# RescueFlow AI

India AI Open Round 2 · Forward Deployed Engineer, Build track. A development foundation for multilingual failed-delivery rescue at Dellivery.

## Run locally

Use Node 24 and npm 11. From the project root run `npm ci`, then `npm run dev`. Open http://localhost:3000 and /api/health. To serve an optimized build run `npm run build` then `npm start`. No account or test login exists yet.

## Environment

Defaults work without a file. Copy .env.example to .env.local for overrides. APP_BASE_URL defaults to the local origin. ENABLE_EVAL_API defaults to false and no evaluation handlers exist. REMINDER_DELAY_MINUTES (45 after contact), ESCALATION_DELAY_MINUTES (30 after reminder) and POLL_INTERVAL_SECONDS (300) are provisional positive integers. No jobs run yet.

Leave TMS_BASE_URL at the supplied host. TMS_API_KEY, OPENAI_API_KEY, OPENAI_MODEL, DATABASE_URL (Postgres), APP_ENCRYPTION_KEY and SESSION_SECRET are for future features. Generate independent random secrets of at least 32 characters. Never use public environment variables or paste real keys into examples.

## Verification and status

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. For browser checks install Chromium with `npx playwright install chromium` or set `$env:BROWSER_CHANNEL="msedge"` in PowerShell with Edge installed. Run `npm run e2e`. Playwright starts a loopback development server on port 3210.

Authorized participants can put ndr_events.jsonl and sample_conversations.jsonl in ignored pilot/ and run `npm run dataset`. Never commit or serve those files.

The landing page, application health, settings, scheduling policy and aggregate inspection work locally. Milestone 2 adds server-only TMS and persistence services. The initial migration and worker coordination run on disposable PostgreSQL 17.12. TMS responses and failure scenarios use synthetic fixtures in tests only. Live TMS verification is blocked by DNS. No hosted database, scheduler, chat, AI, console, evaluation routes, authentication or deployment is active.

See [database setup](docs/database.md) for the separate `npm run test:db` suite, migration and worker calls. The backend requires private database, TMS and security settings. No external service is needed for the landing page. Review [contract assumptions](docs/tms-contract.md) before enabling any live work.

See [discovery](docs/discovery.md), [architecture](ARCHITECTURE.md), [status](docs/project-status.md), [tests](docs/test-report.md), [traceability](docs/traceability-matrix.md) and [submission checklist](docs/compliance.md).

## AI usage log

Milestone 2 — Codex implemented the server adapter, SQL migration and executor, ran isolated PostgreSQL tests and simulated TMS failures, and documented limitations. No runtime LLM or live TMS call succeeded.

21 December 2026 — Codex inspected supplied materials, generated the foundation, tests and documentation, analyzed local aggregates and ran verification. Participant review pending. [Detailed log](docs/ai-usage-log.md).
