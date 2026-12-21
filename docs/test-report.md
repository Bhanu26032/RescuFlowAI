# Local verification · 21 December 2026

## Milestone 4

Final local run passed 149 tests, preserving all 98 existing cases. Node 24.12.0, Windows, PostgreSQL 17.12, Edge. npm run typecheck, lint, worker:build and build passed. Both evaluator routes appeared in the production output. Browser run issued a harmless color environment warning.

- npm test passed 76, including 28 [agent unit cases](../tests/unit/agent.test.ts) for the five reasons, native scripts, schedule expressions, explicit acceptance, policy and invalid decisions.
- npm run test:db passed 71. Ledger 17, conversations and worker 29, [agent and evaluator](../tests/postgres/agent.test.ts) 23, restart 2. Applied 001 then 002 then 003 to a populated disposable cluster. The additional clean database test covers 001 and 002. A compiled worker smoke used disabled AI. Real database restart preceded the fresh-process recovery tests.
- npm run e2e with BROWSER_CHANNEL=msedge passed 2 at 375 and 1280.
- SDK tests intercepted fetch for contracts, privacy, two credentials, synchronous delayed acknowledgement, 401, 404, 408, 429, long cooldown, 500 and malformed output. Other fixtures covered protected addresses, uncertain write, duplicate confirmation, takeover, stale generation, STOP, missing provider, brand override and forced SQL failure. No real provider timeout, translation quality, webhook, TMS write, live billing or delivery was verified.
- npm run dataset validated all rows. After worker build, node --conditions=react-server scripts/evaluate.mjs counted 236 development and 64 reserved rows. Explicit STOP matched all 15 labeled cases and zero others. No AI replay or generalization score.

## Milestone 3

Final commands were npm run typecheck, npm run lint, npm test, npm run test:db (including npm run worker:build), npm run build and npm run e2e with BROWSER_CHANNEL=msedge. TypeScript, ESLint and Next production compilation passed. The existing dependencies were reused. The browser server emitted a color-setting warning only.

| Suite | Passed | Failed |
|---|---:|---:|
| Existing unit and health integration | 48 | 0 |
| Original PostgreSQL ledger | 17 | 0 |
| Conversations, migration, worker and access | 29 | 0 |
| After PostgreSQL and Node restart | 2 | 0 |
| Edge regression at 375 and 1280 px | 2 | 0 |
| Total | 98 | 0 |

All 68 earlier tests remain. [Conversation tests](../tests/postgres/conversations.test.ts) applied 002 over more than 2,000 synthetic NDRs created by 001 tests and compared shipment, NDR, ledger, timeline and opt-out counts. The original uncertain action also recovered after upgrade. Both migrations on an empty second database produced 18 rescue tables. The compiled worker started with two loops, parked a real queue row without creating a message, accepted IPC shutdown and exited 0. SIGTERM and SIGINT use the same stop flag but were not independently exercised.

The clock advanced through 44 minutes, the 45-minute reminder, lease recovery and 30 more minutes to escalation. Verified exactly two agent inbox rows, cancellation on reply, takeover or STOP, lease replacement during drafting and a reply between claim and publication. Simulated remote tests covered repeated acceptance, changed details, premature resolution rejection, blocked standalone dispatch, in-flight takeover and evidence-only reconciliation. STOP persisted across shipments during simulated outage with no acknowledgement. Brand restrictions, operator role checks, encrypted content, scoped tokens, expiration and revocation passed.

[Restart tests](../tests/postgres/restart.test.ts) reclaimed an expired outreach lease with attempt count two and restored an encrypted evaluator reference after a genuine database restart and fresh Node process. The database was stopped afterward. No live endpoints, production messaging, AI responses or hosted services were tested.

## Milestone 2

### Final acceptance review

[Consolidated evidence by requirement](milestone-2-acceptance.md). All 68 checks passed. Vitest 48, real PostgreSQL 17.12 before restart 17 and after restart 1, Edge 2. Type checking, lint and build passed. The bulk test persisted 2,000 shipments and NDRs plus 4,000 events. PostgreSQL restarted on the same data directory before a new Node process replayed one simulated booking. The official host remained unresolved in Codex. Earlier totals below are historical.

### Official reference follow-up

The participant accessed the documentation in a browser. Codex repeated GET / and received curl exit 6 before HTTP. No authenticated integration was exercised. The offline lockfile dry run, typecheck, lint and production build passed. Vitest passed 46/46, native PostgreSQL 17.12 passed 12/12 and Edge passed 2/2, totaling 60/60. New synthetic cases cover 501, 507 and 599, preservation of the write body and key across 507 then 429, and separate open, closed and AWB request URLs. The two new request tests use failure responses only.

### Initial Milestone 2 run

Final run used npm ci --dry-run --offline --no-audit --no-fund, npm run typecheck, npm run lint, npm test, npm run test:db, npm run build and npm run e2e with BROWSER_CHANNEL=msedge. Lockfile, strict checks, lint and production build passed. Edge passed 2/2. Vitest passed 41/41 including all original 16 and 25 new transport/validation tests. The separate PostgreSQL suite passed 12/12. Total 55 passed, 0 failed. Earlier four assertions accidentally included AbortSignal arguments when comparing delays. Checked the delay argument directly and typed injected sleep as Promise<void> before rerunning.

Native PostgreSQL 17.12 initialized from scratch, applied 001 and stopped after verification. Real SQL tests cover transaction rollback, simultaneous reservations, per-credential pause, concurrent duplicate claims, tenant timelines, poll overlap and checkpoint recovery, suppression across AWBs, protected payloads and result interruption. The restart scenario uses a PostgreSQL trigger to abort the final transaction, expires the lease and reconstructs the executor against the same database.

All remote responses are simulated. A 2,000-row iterator used 40 synthetic pages. One lost response yielded two attempts and one logical mutation. Four consecutive losses yielded one mutation, with success only on attributable proof. An unrelated key left UNCERTAIN and blocked conflicting work. Re-submission did not resend. Explicit resume with new evidence succeeded without another write. A simulated outage preserved pending opt-out synchronization. No live TMS, production worker, hosted PostgreSQL or deployment was verified.

## Milestone 1

Windows 10.0.26300, PowerShell 5.1, Node 24.12.0, npm 11.6.2, Git 2.50.0.windows.1.

| Command | Result |
|---|---|
| npm install --no-fund | Installed, audit reported zero vulnerabilities. ESLint 9 deprecated. |
| npm ci --dry-run --offline --no-audit --no-fund | Lockfile accepted, no clean reinstall performed |
| npm run dataset | 2,000 events and 300 samples valid |
| npm run typecheck | Next type generation and strict tsc passed |
| npm run lint | Passed cleanly after naming PostCSS config |
| npm test | 14 unit and 2 route tests passed |
| npm run build | Next production build passed |
| BROWSER_CHANNEL=msedge with npm run e2e | 2 passed, 375 and 1280 px, no horizontal overflow |

Playwright ran npm run dev -- --hostname 127.0.0.1 --port 3210. GET /api/health returned HTTP 200 with application ok at both widths. Invalid foundation flag produced a generic 503 in the route test. Color environment warnings had no test failures.

TMS DNS failed outside and inside sandbox. See [contract](tms-contract.md). No database, AI, evaluator, delivery or deployment tests. Sandbox process startup failed during work, so local verification used approved owner commands. Git operations used command-scoped safe.directory for the workspace because Git and workspace owners differed.
