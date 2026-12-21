# RescueFlow AI • Milestone 2 acceptance • 21 December 2026

**Partial acceptance.** Local verification passed. The participant opened the [official documentation](reference/tms-api-official.md) in a browser. Codex repeated one GET / to the exact host. curl exited 6 before HTTP. This may depend on the environment. There was no tenant creation, authenticated request or remote mutation. No hosted database was used. No Milestone 3 work was started.

## Evidence by acceptance item

Implemented means the named local capability exists and was exercised. Partial means an essential part remains to be verified or provided. All TMS traffic in tests uses injected synthetic fixtures. [Adapter expectations](tms-contract.md) remain provisional. No production fallback exists.

Source paths below are relative to src/lib except SQL, which refers to [supabase/migrations/001_tms.sql](../supabase/migrations/001_tms.sql). Test prefixes identify [U • tests/unit/tms.test.ts](../tests/unit/tms.test.ts), [F • tests/unit/foundation.test.ts](../tests/unit/foundation.test.ts), [P • tests/postgres/ledger.test.ts](../tests/postgres/ledger.test.ts), [R • tests/postgres/restart.test.ts](../tests/postgres/restart.test.ts) and [E • tests/e2e/home.spec.ts](../tests/e2e/home.spec.ts).

| # and capability | Status | Source | Named test and verification | Limitation |
|---|---|---|---|---|
| 1 Endpoint coverage | Implemented | tms/client.ts, tms/schemas.ts | U “provisions only with an explicit bootstrap key and keeps sandbox calls scoped”, “keeps AWB lookup separate from paginated open and closed requests”, “uses exact official bodies and stable idempotency headers for all five actions”. Compared routes and captured requests against the preserved reference. | Response envelopes unverified. |
| 2 Authentication and isolation | Implemented | tms/client.ts, config/server.ts, db/store.ts | U “isolates bearer headers and budgets across concurrent clients”. Checked separate synthetic tokens, header routing and derived fingerprints. P tenant tests use identical AWBs. | Credential rotation needs tenant migration. |
| 3 Bounded retries | Implemented | tms/client.ts | U “bounds HTTP %i retries with exponential jitter”, “bounds network failures and discards transport error details”, “aborts timed out requests”. Reviewed inclusive 500–599 branch, 408, 4 attempts, 250 ms doubling with jitter, 8 s fetch timeout and 30 s per call. | Representative codes tested. Tenant bootstrap gets one attempt to avoid duplicate creation. |
| 4 Throttling | Implemented | tms/client.ts, db/store.ts | U “parses both Retry-After formats and pauses the credential”, “keeps the exact POST and idempotency key across 5xx and 429”. Injected seconds, GMT date and deadline overrun. | No actual 429 received. |
| 5 Shared per-key pacing | Implemented | db/store.ts, SQL | P “coordinates independent workers and credential pauses in SQL”. Two pools contend for the same database row. One immediate reservation, shared pause and independent credential capacity. | Default 24/minute, 2.5 s spacing. Requires shared database. No sustained production load test. |
| 6 Pagination and ingestion | Implemented | tms/client.ts, db/store.ts | U “rejects nonadvancing pagination”. P “persists 2000 synthetic NDRs over 40 pages with ordered timelines”. Verified 40 page calls, 2,000 shipments, 2,000 NDRs and 4,000 events by SQL. | Bulk fixture bypasses pacing. Quota tested separately. |
| 7 Migration | Implemented | SQL, scripts/test-db.mjs | P beforeAll executes 001 on empty PostgreSQL. “uses a real server, rolls back failed transactions” verifies rollback. | No hosted migration. |
| 8 Constraints and tenancy | Implemented | SQL, db/store.ts | P “checks migrated indexes and rejects cross-tenant shipment references”. Query pg_tables and pg_indexes and require foreign-key error 23503. | Backend-scoped SQL. Production grants and RLS review pending. |
| 9 Persistent ledger | Implemented | tms/actions.ts, db/store.ts, SQL | P “retries a lost response using one persisted key”. Read stored ciphertext, attempts and key. Conditional claim precedes HTTP. | Caller must retain the confirmation UUID. |
| 10 Identity across restarts | Implemented | tms/actions.ts, db/store.ts, scripts/test-db.mjs | P “prepares one uncertain booking for process restart” and R “replays one durable booking after Node and PostgreSQL restart”. Same key and payload digest required after restart. | Requires the same durable data and secrets. |
| 11 Lost response | Partially implemented | tms/actions.ts, tms/client.ts | P “recovers an expired claim after remote success before commit”. A SQL trigger aborts result persistence. Expired lease recovery records one success for one simulated mutation. | Remote deduplication and key retention unknown. |
| 12 Concurrent duplicates | Implemented | tms/actions.ts, SQL | P “serializes duplicate confirmations and allows a later confirmation”. Three submissions produce one POST. Mismatch rejected, later confirmation permitted. | Distinct confirmed decisions have distinct keys. |
| 13 Reconciliation | Partially implemented | tms/actions.ts, tms/schemas.ts | P “reconciles repeated loss only with attributable proof”, “escalates inconclusive evidence and blocks conflicting work”, “holds a conflicting write for reconciliation without automatic retry”. Require matching shipment, action, key and positive proof. | Live evidence format unknown. Review uses pending() and explicit resume(), no desk UI. |
| 14 Five actions | Implemented | tms/schemas.ts, policies/schedule.ts, tms/client.ts, tms/actions.ts | U “uses exact official bodies and stable idempotency headers for all five actions”, “requires house number, explicit RTO reason and valid IST day”. F “accepts day three before IST midnight, rejects day four”. Strict body, date, Sunday and slot checks. | Confirmation authorization belongs to the future engine. Unusual house number formats may require clarification. |
| 15 Pincode gating | Partially implemented | tms/client.ts, tms/schemas.ts | U “rejects malformed pin %s”, “fails closed when serviceability is unavailable”. P “records rejected serviceability without a mutation”. Negative and unavailable checks prevent POST. | Official serviceability JSON unverified. |
| 16 Timeline | Implemented | db/store.ts, tms/actions.ts, SQL | P “deduplicates overlapping polling and trusted webhook hints across tenant boundaries”. Verified ordered, scoped, deduplicated events. R verifies pre-restart history retained. | Local events only. Remote delivery history unverified. |
| 17 Polling and deduplication | Implemented | db/store.ts, tms/client.ts | P “resumes a failed page, then suppresses the same contact across shipments”. Observed pages 1, 2, 2. Concurrent polls give one claim. U “deduplicates across nonconsecutive closed pages”. | Five-minute interval from completion. External scheduler still needed for continuous execution. |
| 18 Webhook readiness | Partially implemented | db/store.ts, tms/client.ts | P “deduplicates overlapping polling and trusted webhook hints across tenant boundaries”. Re-fetch by AWB, reject missing NDR, deduplicate repeated hints. U registration test checks route. | Official authentication, payload and replay rules unknown. No public receiver or registration. |
| 19 Credentials and PII | Implemented | config/server.ts, db/store.ts, tms/client.ts, SQL | P “protects addresses and rejects ciphertext under another tenant or confirmation”. Checked encrypted payload, contact digest, key fingerprint, timeline omission and decryption isolation. U “restricts origin and sends server bearer header”. | No retrievable TMS credential stored. AWBs and NDR IDs remain in backend SQL. Secret rotation, log review and future AI masking remain pending. |
| 20 Regression coverage | Implemented | package.json, scripts/test-db.mjs, tests/ | E “foundation at 375” and “foundation at 1280”, tests/integration/health.test.ts “health with flag %s” and suites above. 68 passed, 0 failed. | Browser checks exercise landing page and health only. |

## Endpoint inventory

All paths below follow /v1. Tms.createTenant sends POST /sandbox/tenants. pages reads GET /ndr with open or closed status, page and per_page. lookup reads GET /ndr?awb=. shipment reads GET /shipments/{awb}. serviceability reads GET /pincodes/{pincode}. registerWebhook sends POST /webhooks and createSynthetic sends POST /sandbox/ndr. Executor.submit and resume use Tms.dispatch to POST /shipments/{awb}/ followed by reattempt, address, payment-mode, rto or opt-out. Administrative callers supply their own stable UUID. Shipment keys are persisted by the ledger. No evaluator contract or public route changed.

## Storage and reproducibility

Windows, Node 24.12.0, native PostgreSQL 17.12 from the existing ignored private/tools installation. The runner creates a fresh UTF-8 cluster, SCRAM authentication and a random loopback port. It applies 001 in a transaction. The eight rescue tables are tenants, shipments, ndrs, shipment_events, action_ledger, sync_checkpoints, opt_outs and rate_limits. Tenant plus AWB and tenant plus external NDR ID are unique. Composite shipment foreign keys isolate children. Confirmation uniqueness, a globally unique idempotency key and the partial one_active_change index prevent conflicting unresolved non-opt-out actions. Timeline order uses timestamp and identity. The database stores UTC instants in timestamptz. Business dates use Asia/Kolkata.

The first process commits an uncertain write after four simulated losses. A separate test-only table in public records logical bookings. The runner restarts PostgreSQL on the same data directory. A new Vitest process reconnects, decrypts the persisted payload, resumes and verifies five total calls, one booking and one final success. The SQL trigger case separately covers interruption before the result commit. This proves process restart persistence with retained disk and keys. It does not test disk loss, a machine crash or TMS retention. Each new test command creates a different disposable cluster and shuts it down afterward.

No external setup is needed to rerun the suite in this workspace. For persistent operation follow [database setup](database.md) with a stable local or hosted PostgreSQL database, migration 001, backend-only grants, private DATABASE_URL, APP_ENCRYPTION_KEY, SESSION_SECRET and official TMS settings. Never share keys in chat. Do not rotate binding secrets without migrating outstanding state.

## Execution and acceptance boundary

Ran Git status, history and tracked file inspection, reviewed the reference, project requirements, migration, code and tests, checked the native server version and made one status-only curl request. Used the existing formatter and ran npm run typecheck, npm run lint, npm test (48), npm run test:db (17 plus 1), npm run build and npm run e2e with Edge (2). All passed. No reinstall, publication or deployment. The original 60 checks remain. New checks cover isolation, network exhaustion, bulk SQL ingestion, schema constraints, address protection, conflict handling and both restart phases.

M1 remains complete. M2, M4, M6 and B2 are partial. M3 and M5 are pending. Before final live sign-off, arrange a runner with DNS access to the supplied hostname. Create or reuse one dedicated sandbox tenant privately, inspect sanitized response fields, verify listing, pagination, shipment lookup and serviceability, then verify writes on dedicated synthetic shipments only. Confirm deduplication retention and webhook authentication. Do not change DNS settings or publish credentials.

## Git history entering this review

- 013978830056b12925129de1bb565a5e5fa17374 — official reference and bounded 5xx retries
- f07c856504c5d2d4cf9731231b56e5cb67eaab32 — PostgreSQL-backed polling, quotas and recoverable actions
- 3c1057bba7ad859afea35eb8121a86cf99a0fe69 — project foundation and discovery

The review commit is the commit introducing this report. Run git log -1 -- docs/milestone-2-acceptance.md to identify it at acceptance.

## Project tree

All source, documentation, configuration and test files are shown. Generated directories, Git internals and ignored local tool and test-cluster contents are collapsed. Pilot inputs remain ignored.

```text
D:\Inida AI Open Hackathon
├── .env.example
├── .git/
├── .gitignore
├── .next/
├── 1797832543967-dellivery_pack_v1.zip
├── AGENTS.md
├── ARCHITECTURE.md
├── README.md
├── docs/
│   ├── ai-usage-log.md
│   ├── compliance.md
│   ├── database.md
│   ├── dataset-analysis.md
│   ├── decisions.md
│   ├── discovery.md
│   ├── milestone-2-acceptance.md
│   ├── project-status.md
│   ├── reference/
│   │   └── tms-api-official.md
│   ├── requirements.md
│   ├── roadmap.md
│   ├── test-report.md
│   ├── tms-contract.md
│   └── traceability-matrix.md
├── eslint.config.mjs
├── next-env.d.ts
├── node_modules/
├── package-lock.json
├── package.json
├── pilot/
│   ├── README.md
│   ├── client_brief.md
│   ├── kickoff_transcript.md
│   ├── ndr_events.jsonl
│   └── sample_conversations.jsonl
├── playwright.config.ts
├── postcss.config.mjs
├── private/
│   ├── test-*/
│   └── tools/
├── scripts/
│   ├── inspect.mjs
│   └── test-db.mjs
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── health/
│   │   │       └── route.ts
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   └── lib/
│       ├── config/
│       │   ├── schema.ts
│       │   └── server.ts
│       ├── db/
│       │   └── store.ts
│       ├── policies/
│       │   └── schedule.ts
│       └── tms/
│           ├── actions.ts
│           ├── client.ts
│           └── schemas.ts
├── supabase/
│   └── migrations/
│       └── 001_tms.sql
├── test-results/
├── tests/
│   ├── e2e/
│   │   └── home.spec.ts
│   ├── integration/
│   │   └── health.test.ts
│   ├── postgres/
│   │   ├── ledger.test.ts
│   │   ├── restart.test.ts
│   │   └── support.ts
│   └── unit/
│       ├── foundation.test.ts
│       └── tms.test.ts
├── tsconfig.json
└── tsconfig.tsbuildinfo
```
