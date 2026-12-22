# Local verification · 22 December 2026

## Milestone 8

Starting revision c05f4b6a42979282b8758ff07ec151691f62a6a8 had 219 automated cases. With existing Node 24 and PostgreSQL 17.12 on Windows, npm.cmd run local:db applied migration 006 to separate local databases. Each has 23 rescue tables. npm.cmd run typecheck, npm.cmd run lint, npm.cmd run worker:build and npm.cmd run build passed. Next.js 16.5.3 built the customer, evaluator and operations routes. An early build found a string assertion typed as an object in the new brand test. Correcting the assertion restored the build and the dependent demo server.

| Command | Passed | Evidence |
| --- | ---: | --- |
| npm.cmd test | 111 | Dataset, strict scoring, projection, calendar, address grammar, provider accounting, serviceability and prior units and integrations |
| npm.cmd run test:db | 98 | Native disposable PostgreSQL, migrations, races, evaluator JSON, duplicate launches, admin authorization, brand restrictions, heartbeat, encrypted credentials, engine and database restarts |
| npm.cmd run e2e | 3 | Edge, Next.js, anonymous customer access and responsive pages |
| npm.cmd run test:chat | 21 | Edge customer and operations workflows, evaluation history and no browser launch controls |

Total 233. The 300 conversations are separate observations. Local provider and TMS fixtures exercise SDK and HTTP handler behavior including loss, throttling and unresolved results. Negative smoke, genuine and live CLI invocations returned exit code 1 without approval. No billable inference or authenticated external operations were performed.

### Controlled evidence

Run afeed7a5-2abb-483b-93e3-6f1453d0aad2 used the working tree before commit. Full replay and report regeneration completed. Of 300 selected and executed, 89 passed, 211 failed, zero skipped, with 54/207 development and 35/93 reserved matches. Local case median, p95 and p99 were 306, 461 and 543 ms. Observed safety checks passed 300/300. There were zero detected unauthorized attempts, provider errors or gold-calendar conflicts. No usage, cost or actual delivery data is available.

- Language matches were English 20/94, Hinglish 16/88, Hindi 16/69 and Tamil 37/49. These measure outcome match grouped by supplied language.
- Reattempt 18/97, address 6/55, prepaid 0/31, RTO 2/26, silence 21/21, polite closure 7/20, redirect 3/18, no promise 17/17 and STOP 15/15.
- NDR reason matches were address issue 21/70, unreachable 38/101, refused 15/45, future request 9/47 and COD 6/37.
- Primary misses were 150 confirmation, 53 intent and 8 address extraction. Correct proposals appeared in 176/209 required cases. Only 26/209 had accepted confirmations. The fixture verified 41/224 expected writes including opt-outs. It counted 24 initiated recoveries.
- Earlier controlled runs matched 83/300. Preserving multi-part addresses and distinguishing local pin labels from city names yielded six strict address matches. Street, landmark and pin each matched 47/55 and city 45/55. Both date and slot checks matched 97/97. No confirmation was supplied artificially. Controlled language selection and intent heuristics limit conclusions. No genuine model comparison is available.

See [methodology](evaluation-methodology.md) and [external checks](external-verification.md).

# Local verification · 21 December 2026

## Milestone 7

219 tests passed on Windows with Node 24 and PostgreSQL 17.12. Unit and integration 102. Disposable database 94 including ledger 17, conversation and worker 29, agent and evaluator 46, restart 2. Existing browser suite 3. Production UI with isolated transports 20 including customer 15 and operations 5. TypeScript, lint, worker compilation and Next build passed. Edge covered 320, 375, 390, 768, 1280 and 1440 px. See [benchmarks and limitations](operations.md). The login, filtered list, takeover, message exchange, STOP, release, offline recovery, priority, analytics, brands, health and responsive navigation ran against PostgreSQL. Earlier selector and pagination fixture failures were corrected and rerun. Tests also exercised the real file launcher. No genuine AI or TMS test was run.

## Milestone 6

209 passing automated cases on Windows. npm run typecheck, npm run lint, worker:build and npm run build passed. Next built /, /chat, /api/customer, health and both exact evaluator routes.

| Command | Passed | Evidence |
| --- | ---: | --- |
| npm test | 102 | Existing unit and integration coverage, including IST calendar and invalid dates |
| npm run test:db | 89 | Disposable PostgreSQL 17.12. Ledger 17, conversations 29 including worker process, agent and evaluator 41 including two browser API cases, restart 2 |
| npm run e2e | 3 | Edge landing at 375 and 1280, anonymous Next customer API denial and no-store |
| npm run test:chat | 15 | Edge production UI with isolated transport harness and persistent local PostgreSQL. See tests/customer/chat.spec.ts |

Customer cases cover all five reasons and four languages, missing and expired session, takeover, STOP, closure, reconnection, literal markup, keyboard input, language change during review, pincode rejection and outage, uncertain action, stale proposal, duplicate click, session replacement and 320/375/390/768/1280 layouts. Inspected synthetic screen captures including desktop and mobile layouts. No clipping observed on inspected screens. No independent screen reader or native language certification. Color environment warnings from the browser runner were nonfatal.

Separately stopped and restarted the persistent cluster. Both reads showed 34 demo conversations, 76 messages, 9 ledger actions and 271 events. All four counts stayed zero in rf_app. Later test runs add synthetic records. The staged-file inspection found no exact pilot matches among checked values of eight or more characters. Three credential-pattern hits in scripts/local-db.mjs were variable assignment templates using runtime values. This is a targeted check with no general leak-free guarantee. [Demo and review](customer.md).

## Milestone 5

Final Windows run passed 191 tests, retaining the 149 baseline cases. TypeScript, ESLint, standalone worker compilation, Next production build with both evaluator paths and Edge regressions passed. The browser harness reported only a color setting warning.

- npm test passed 102 including 26 new cases in tests/unit/hardening.test.ts for consent, corrections, refusal, context and scoring.
- npm run test:db passed 87 on native PostgreSQL 17.12. Ledger 17, conversations 29, agent and evaluator 39, restart 2. Exercised fresh 001 through 004 on the separate empty database and the existing populated upgrade path. Verified immutable identity, conflicting 503 evidence, tenant-scoped query results, all five dispositions, STOP before and during processing, confirmed-but-unsent withdrawal, in-flight outcome retention, concurrent worker and synchronous claim, throttling and streamed size limits. Compiled worker smoke used a synthetic tenant and disabled inference. Restart tests used a fresh Node process after pg_ctl restart.
- npm run e2e passed 2 at 375 and 1280.
- The first PostgreSQL run found that joining a flat number to a street with a comma broke recognition. Corrected the delimiter and passed the original test on rerun. A short Tamil test string overlapped a pilot phrase. After rewording and separating acceptance and correction cases, reran typecheck, lint and all unit and integration tests. The staged scan found zero credential-pattern hits and zero selected pilot field matches of eight or more characters. No external credential, model or sandbox mutation used.

### Local evaluator samples in milliseconds

One route-handler measurement each from a prepaid request through its confirmation after conversation startup. Real PostgreSQL and intercepted SDK and TMS transports. The timed fixture bypasses ordinary TMS reservation waits, verified separately in ledger tests. No HTTP network or hosting overhead.

| Condition | ms |
|---|---:|
| Normal | 151 |
| Provider delay 120 ms | 317 |
| TMS delay 120 ms | 294 |
| HTTP 429 then retry after one second | 1182 |
| First response lost | 481 |
| Two concurrent confirmations | 141 |
| Conversation row locked 120 ms | 237 |

These samples do not predict live latency. The [operating guide](hardening.md) explains bounds and remaining checks.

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
