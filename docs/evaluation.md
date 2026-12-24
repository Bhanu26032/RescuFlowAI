## Zero-cost 9D modes

Use npm run evaluate -- local for the embedded classifier, npm run evaluate -- controlled for the historical rule interpreter and npm run evaluate:holdout for the separate linguistic check. The stored mode genuine is distinguished by model ID. The older genuine, smoke and live CLI arguments below are paid-provider paths and must remain disabled for a zero-cost run. The sandbox lab is separate and requires specific write authorization.

# Milestone 8 evaluation guide

Run from the repository root in Windows PowerShell with Node 24, existing dependencies, local Git history, PostgreSQL binaries and the original private pilot folder. Keep private/ and .env.local on an access-controlled disk. Never attach them to a submission.

```powershell
npm.cmd run local:db
npm.cmd run dataset
npm.cmd run evaluate -- controlled
npm.cmd run evaluate -- controlled --reserved
npm.cmd run evaluate -- report
```

The first command starts or reuses local PostgreSQL on loopback port 55472. Evaluation uses rf_eval with separate credentials and encryption material. Keep the generated eval.env private. The runner checks database, role, host and port. The original app and personal demo databases remain separate. Use --development to inspect only the 207 development cases. The report command exports the newest stored summary again. Each completed or stopped evaluation writes private/evaluations/<run UUID>.json and .csv. JSON carries aggregate, per-check and sanitized case results. CSV contains case numbers, group, classification, timing and failed checks. Use the JSON commit, dirty flag, UTC timestamp, prompt version, mode, model and checksum to identify a run.

Run `npm.cmd run local:db` to set up aggregate history for the local sandbox desk, then open Evaluation after starting the desk. For the separate simulation, run `npm.cmd run build` and `npm.cmd run demo`, then review `http://127.0.0.1:3211/ops/evaluation` after administrator login. Keep the simulation credentials in the ignored desk file. History retains the 15 most recent stored runs and the latest genuine completed run even if it is older. It defaults to that genuine run. Managed reporting requires a matching tenant and administrator session. Evaluation runs start through the authorized CLI.

## Paid evaluation only after explicit permission

First verify billing, current model support and per-million token rates for the intended provider account. Supply OPENAI_API_KEY and OPENAI_MODEL locally in ignored .env.local. Set AI_PRICING_VERIFIED_MODEL equal to OPENAI_MODEL, AI_PRICING_DATE to the verified YYYY-MM-DD date, AI_INPUT_USD_PER_M and AI_OUTPUT_USD_PER_M to positive prices, and EVAL_MAX_USD to a positive approved budget for one run. Optional AI_CACHED_INPUT_USD_PER_M defaults to the normal input rate. Never paste credentials into chat. A new UUID represents a separate spending decision. Do not rerun a failed or interrupted job under another UUID until invoices, remaining approval and any writes have been checked.

Run only the approved block. First run the ten synthetic cases and inspect the private report before authorizing a larger workload.

```powershell
$env:EVAL_RUN_ID = [guid]::NewGuid().ToString()
npm.cmd run smoke:ai -- --approve-api-spend
```

For all 300 cases with genuine inference and simulated TMS use

```powershell
$env:EVAL_RUN_ID = [guid]::NewGuid().ToString()
npm.cmd run evaluate -- genuine --approve-api-spend
```

A separate reserved run incurs additional charges. The full report already includes reserved results.

```powershell
$env:EVAL_RUN_ID = [guid]::NewGuid().ToString()
npm.cmd run evaluate -- genuine --reserved --approve-api-spend
```

The database serializes launches with an advisory lock. The primary key rejects duplicate run IDs across restarts. An abrupt process exit can leave a running record without final totals. The lock releases on disconnect. Never infer zero spend from an incomplete record. Use a provider-side budget as well. The CLI reserves 32,768 input and 1,200 output tokens per attempt, limits the user projection to 8 KiB, and replaces reservations with measured usage. Missing usage stops the run and invalidates cost. Per-call estimates account for cached input. An estimate can differ from an invoice. Cost per conversation uses executed cases, per pass uses strict matches and per initiation uses verified recovery actions. No downstream delivery evidence exists for the ₹10 target.

See [methodology](evaluation-methodology.md), [external checks](external-verification.md) and [test evidence](test-report.md).

## Milestone 8 file inventory

Changes from c05f4b6. A means added and M means modified.

```text
M	.env.example
M	ARCHITECTURE.md
M	README.md
M	docs/ai-usage-log.md
M	docs/compliance.md
M	docs/customer.md
M	docs/database.md
M	docs/decisions.md
A	docs/evaluation-methodology.md
A	docs/evaluation.md
A	docs/external-verification.md
M	docs/hardening.md
M	docs/operations.md
M	docs/project-status.md
M	docs/requirements.md
M	docs/roadmap.md
M	docs/test-report.md
M	docs/traceability-matrix.md
M	package.json
A	scripts/benchmark.mjs
M	scripts/demo.mjs
M	scripts/evaluate.mjs
M	scripts/local-db.mjs
A	scripts/meter.mjs
A	scripts/replay.mjs
A	scripts/scenarios.mjs
A	scripts/score.mjs
M	scripts/smoke.mjs
A	scripts/tms-check.mjs
M	src/app/api/ops/route.ts
M	src/app/ops/[[...path]]/page.tsx
M	src/app/ops/console.tsx
A	src/app/ops/evaluation.tsx
M	src/app/ops/shared.ts
M	src/app/ops/summary.tsx
M	src/lib/ai/provider.ts
A	src/lib/jobs/heartbeat.ts
M	src/lib/jobs/worker.ts
M	src/lib/ops/http.ts
M	src/lib/security/gateway.ts
A	supabase/migrations/006_evaluation.sql
M	tests/customer/ops.spec.ts
M	tests/postgres/agent.test.ts
M	tests/postgres/restart.test.ts
M	tests/unit/agent.test.ts
A	tests/unit/evaluation.test.mjs
```

### Complete tracked project paths

Generated dependencies, private records and local build artifacts are excluded.

```text
.env.example
.gitignore
AGENTS.md
ARCHITECTURE.md
README.md
docs/agent.md
docs/ai-usage-log.md
docs/compliance.md
docs/conversations.md
docs/customer.md
docs/database.md
docs/dataset-analysis.md
docs/decisions.md
docs/discovery.md
docs/evaluation-methodology.md
docs/evaluation.md
docs/external-verification.md
docs/hardening.md
docs/milestone-2-acceptance.md
docs/operations.md
docs/project-status.md
docs/reference/tms-api-official.md
docs/requirements.md
docs/roadmap.md
docs/test-report.md
docs/tms-contract.md
docs/traceability-matrix.md
docs/worker.md
eslint.config.mjs
next.config.ts
package-lock.json
package.json
playwright.chat.config.ts
playwright.config.ts
postcss.config.mjs
scripts/benchmark.mjs
scripts/demo.mjs
scripts/evaluate.mjs
scripts/inspect.mjs
scripts/local-db.mjs
scripts/meter.mjs
scripts/purge.mjs
scripts/replay.mjs
scripts/scenarios.mjs
scripts/score.mjs
scripts/smoke.mjs
scripts/test-db.mjs
scripts/tms-check.mjs
src/app/api/customer/route.ts
src/app/api/eval/conversations/[id]/messages/route.ts
src/app/api/eval/conversations/route.ts
src/app/api/health/route.ts
src/app/api/ops/route.ts
src/app/brand.tsx
src/app/chat/chat.css
src/app/chat/details.tsx
src/app/chat/labels.ts
src/app/chat/page.tsx
src/app/chat/session.ts
src/app/delivery.tsx
src/app/globals.css
src/app/layout.tsx
src/app/login/page.tsx
src/app/ops/[[...path]]/page.tsx
src/app/ops/console.tsx
src/app/ops/evaluation.tsx
src/app/ops/ops.css
src/app/ops/records.tsx
src/app/ops/shared.ts
src/app/ops/summary.tsx
src/app/page.tsx
src/lib/ai/agent.ts
src/lib/ai/copy.ts
src/lib/ai/evaluator.ts
src/lib/ai/provider.ts
src/lib/config/schema.ts
src/lib/config/server.ts
src/lib/conversations/access.ts
src/lib/conversations/operations.ts
src/lib/conversations/policy.ts
src/lib/conversations/records.ts
src/lib/conversations/service.ts
src/lib/customer/http.ts
src/lib/db/store.ts
src/lib/jobs/handlers.ts
src/lib/jobs/heartbeat.ts
src/lib/jobs/queue.ts
src/lib/jobs/worker.ts
src/lib/ops/http.ts
src/lib/ops/queries.ts
src/lib/policies/schedule.ts
src/lib/security/gateway.ts
src/lib/tms/actions.ts
src/lib/tms/client.ts
src/lib/tms/schemas.ts
supabase/migrations/001_tms.sql
supabase/migrations/002_conversations_jobs.sql
supabase/migrations/003_ai.sql
supabase/migrations/004_integrity.sql
supabase/migrations/005_operations.sql
supabase/migrations/006_evaluation.sql
tests/customer/chat.spec.ts
tests/customer/ops.spec.ts
tests/decisions.ts
tests/e2e/home.spec.ts
tests/integration/health.test.ts
tests/postgres/agent.test.ts
tests/postgres/conversations.test.ts
tests/postgres/ledger.test.ts
tests/postgres/restart.test.ts
tests/postgres/support.ts
tests/unit/agent.test.ts
tests/unit/evaluation.test.mjs
tests/unit/foundation.test.ts
tests/unit/hardening.test.ts
tests/unit/tms.test.ts
tsconfig.json
tsconfig.worker.json
```

## Milestone 8.1

The controlled provider now identifies itself as rules-v2. See the [stage definitions](evaluation-methodology.md) and [measured results](test-report.md). The commands above remain valid. Run npm.cmd run evaluate -- controlled --development for development checks and npm.cmd run evaluate -- controlled for the complete split comparison. The file inventory above records the original Milestone 8 commit.

## 9C evidence boundary

The controlled score measures the local engine paired with the rule-based interpreter. Its accepted actions are initiated interventions. The benchmark has no physical delivery proof and cannot supply a cost per confirmed rescue. The operations report distinguishes paid usage estimates from complete INR allocations. The previously reviewed reserved cases are regression examples. Use new unseen cases for quality claims.
