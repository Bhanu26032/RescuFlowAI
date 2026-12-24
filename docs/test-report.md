## Final acceptance audit

Amplify application revision `9e8b04f` passed both exact evaluator endpoints with HTTP 200 using the organizer credential and a non-confirming follow-up. The isolated writer passed a rolled-back insert probe. The live Ops workflow resolved three distinct simulated escalations, increasing the scoped count from 5 to 8. The shipment states and timelines persisted after reload, replay did not add a resolution, and an independent browser retained the baseline count. See the [official sandbox evidence](tms-contract.md) for the separate write-back tests and address limitation.

## Authorized sandbox shipment parity

Amplify deployment `yz4swsvgxc` serves commit `cfaa7b1`. The private route authenticated to the official sandbox, checked the fresh synthetic shipment, and returned HTTP 409 before issuing an invitation because the contact matched a prior STOP. There is no public provisioning route. The build, 220 unit and integration tests, and 129 isolated PostgreSQL tests passed. The PostgreSQL tests covered official action counts using controlled test inputs and kept delivery outcomes unchanged.

A fresh Edge session completed a simulated reattempt on the public URL. The stored case showed a simulated resolution, Overview and Analytics moved Contacted and Resolved from five to six for that session, and verified and downstream counts stayed unchanged. All seven Ops endpoints responded successfully. The anonymous cohort still had 2,000 NDRs and 2,000 shipments, and Evaluation retained 27 runs with seven genuine completions. The official action and public cutover remain pending an eligible synthetic shipment.

## Hosted official sandbox parity

Amplify deployment `kil4icpvia` serves commit `5154938`. Native readiness returned HTTP 200, and the native configuration points to the official sandbox with feed polling disabled. The private production Lambda reached and authenticated to the same official sandbox. A fresh synthetic NDR received the previously opted-out contact, so private provisioning returned HTTP 409 before issuing an invitation. There is no public provisioning route. An official shipment action remains unverified.

On the public URL, a fresh Edge session completed the simulated reattempt on `DLV58DE101956`. A subsequent database-backed read returned a resolved shipment with `resolution=Simulated` and no attention flag. Overview and Analytics agreed on six contacted and six resolved, up from five each, with one simulated resolution and no increase in verified or downstream delivery counts. The anonymous view retained all 2,000 pilot NDRs and 2,000 unique shipments. The build, 219 automated tests, and 129 isolated PostgreSQL tests passed.

## Live KPI synchronization

On Amplify deployment `csj5e5hlju` (`96c52a4`), a fresh Edge session replied and confirmed a simulated reattempt for `DLV58DE101956`. Contacted rose from five to six on reply, resolved rose from five to six on confirmation, and silence awaiting review fell from 1,994 to 1,993. Shipments cleared the case's priority flag. Overview and Analytics agreed across repeated reads. Both kept 2,000 NDRs and 2,000 unique shipments, and downstream delivery metrics and the independent anonymous view stayed unchanged. The production build, 217 automated tests, and 129 isolated PostgreSQL tests passed.

## Shipment-specific chat in production

Amplify Basic deployment `rfyyof2fni` serves revision `04691a9`. In a fresh Microsoft Edge session, exact-reference filtering found `DLV58DE101962`. **Open customer chat** opened the existing conversation directly in a new tab. The customer asked for a morning delivery and the AI proposed a delivery reattempt. After confirmation the simulated action succeeded. The conversation became `RESOLVED` with verified execution while the NDR stayed open pending physical delivery.

After the customer tab closed, the originating Ops tab refreshed and displayed that shipment's conversation, timeline with `action_succeeded`, and verified resolution. A fresh API read returned the same committed case data. Overview showed one outreach, one contacted and one resolved in the judge session. The original cohort retained 2,000 reports, 2,000 unique shipments, five contacted and five resolved. An independent browser received the original shipment detail without any judge messages. Shared mutations returned HTTP 403 and chat access without a session returned HTTP 401.

All seven public Ops pages received HTTP 200 from their browser API requests without login. Evaluation returned all 27 recorded summaries, with seven genuine completed runs of 300 samples each. The existing RDS writer role saw exactly its session tenant, and a probe could update zero historical rows. `npm run build` succeeded, `npm test` passed 217 tests, and the native readiness check on port 3215 returned HTTP 200.

## Interactive production verification

Deployment `dki08ela6u` on `f818695` returned HTTP 200 for all seven public screens and their browser API requests. The migration checked every authorized sandbox reference, attempted timestamp, conversation state and resolution timestamp. The dashboard matched the workstation’s 2,000 pilot records, 2,000 unique pilot shipments, five contacted and five resolved. Shipments found `DLV58DE101962` and the separate sandbox filter returned six recorded checks. Evaluation retained all 27 completed summaries with 20 controlled and seven genuine classifications, including the 300-sample provenance.

A new Edge context entered the live judge flow at `/chat/demo` and exchanged the existing single-use invitation. The AI proposed a reattempt. The customer's confirmation resolved the sandbox case, and its operational timeline showed the accepted simulated action. A second independent browser context requested human assistance, took over as the demo operator, sent a reply, and returned control to automation. A request carrying the other session's scope was rejected. Public historical mutation requests remained denied, and pilot metrics were unchanged after both chat sessions. The local readiness endpoint on port 3215 returned HTTP 200.

The original 300 samples and authorized case-level evaluation output are preserved privately. The running judge chat uses the embedded classifier and simulated shipment execution. The historical display contains approved operational metadata with customer content omitted.

## Live Amplify Basic verification

Amplify Gen 3 reported deployment `zcmxhi3ojg` successful and active for Git revision `c4bb734`. A fresh Microsoft Edge browser context received HTTP 200 from the page and the browser's Ops API on Overview, Shipments, Inbox, Brands, Analytics, System health, and Evaluation. It had no RescueFlow operator or customer authentication cookie. Readiness verified PostgreSQL migrations, embedded AI, and a current simulated-transport worker heartbeat.

- Overview rendered 2,000 NDRs and 2,000 unique shipments.
- Shipments listed 2,000 records and passed pagination and exact-reference filtering.
- Inbox listed 2,000 conversations and returned case details without private transcript text.
- Brands returned 10 policies. Analytics rendered the brand chart against the 2,000-record pilot cohort.
- System health reported PostgreSQL connected, worker available, and local TF-IDF with simulated TMS.
- Evaluation listed 27 completed runs. All seven genuine runs used 300 samples, and the latest stored genuine run reported 300 matches. These benchmark outcomes used simulated TMS.

Public mutation, transcript reveal and cross-origin requests returned 403. The customer and external evaluator APIs returned 404 in the public demo mode. The home and chat page shells returned 200. No local operational data was modified. Automatic approval blocked a proposed upload of the private evaluation source and case-level archive. The previously verified encrypted local backup was retained.

Amplify no longer listed the unattached legacy connector after removal. A subsequent public readiness request returned HTTP 200 with `ready: true`, `ai: configured` and `worker: true`.

## Amplify migration preparation

The Basic-compatible HTTPS bridge passed all seven authenticated Ops checks against the running private RDS instance. It returned 2,000 shipment labels, 27 stored evaluation runs with seven genuine completions, healthy worker heartbeat and configured embedded AI. Unsigned calls, mutation commands and transcript reveal were denied. The release build, type checking, lint, 216 unit and integration checks and five PostgreSQL deployment checks passed before the production push.

The two authoritative JSONL files matched the supplied extraction byte-for-byte. `node scripts/prepare-judge-pilot.mjs --write` checked pinned SHA-256 digests, 2,000 distinct source NDRs and shipments, and all 300 uniquely identified evaluation samples. The five-field public projection has 2,000 new event IDs, 2,000 new shipment labels, and identical brand, reason, and language group counts. It excludes the six sandbox records and private source identifiers, contact fields, and free text. `node scripts/prepare-judge-evaluation.mjs --write` checked all 27 stored reports against the sample digest, including seven genuine runs that covered all 300 cases.

`npm run build:release`, `npm run typecheck`, and `npm run lint` passed. `npm test` passed 214 checks. `npm run test:deploy` passed five checks, including the seven judge views against a restricted PostgreSQL role. A case detail returned no private messages. Cross-origin, takeover, transcript review, and direct PostgreSQL modification were denied. These checks ran before AWS provisioning.

The subsequent Fargate release task exited zero after applying all six schema migrations. Private encrypted RDS PostgreSQL 17.12 matched every row of the prepared public projection and all 27 reporting summaries. It contained 2,000 NDRs, 2,000 unique shipment labels and 2,000 initialized conversations. The ARM Fargate worker reported `HEALTHY`, verified its PostgreSQL heartbeat, and passed the embedded classifier startup check. It used the simulated transport with polling disabled. AWS rejected the production network connector attachment because Amplify Basic lacks VPC connectivity. A new Edge context loaded all seven public Ops pages with HTTP 200 for the page and HTTP 403 from `/api/ops`. The existing deployment is still active.

`aws amplifygen3 env get`, `deployment get`, `var list`, and `logs get` verified the active deployment and runtime configuration. The official URL returned `origin_denied` from `POST /api/ops` and 503 from readiness. The API accepted the default localhost origin at its origin check and then reported `database_url_missing`. Runtime logs also recorded the missing database URL.

`node --env-file=.env.local scripts/audit-ndr.mjs` reconciled 2,000 pilot records and six recorded sandbox checks. Read-only queries identified PostgreSQL 17.12. PostgreSQL 17 tools created encrypted custom-format backups of the two databases and a role-definition backup that omits role passwords. The backup key is protected by Windows DPAPI. `pg_restore` succeeded in a network-isolated disposable PostgreSQL 17 container. Restored counts matched 2,006 NDRs, 2,006 shipments, 2,004 conversations, 10 brands, 16,240 shipment events, 20 completed controlled runs, and seven completed genuine runs. The rehearsal used the disposable owner. Cloud role grants, hosted schema history, cohort access, AI and worker operation still require verification.

## Targeted workstation corrections

`npm run dataset` validated 2,000 NDR events with 2,000 unique event IDs and AWBs, plus 300 unique sample conversations. Both JSONL files matched the extracted official pack byte-for-byte. The read-only `audit-ndr.mjs` found 2,006 stored events and shipments. Six exact event IDs matched the sandbox journals for reattempt, RTO, payment-mode, STOP, address, and the distinct-address contact check. The other 2,000 had no exact source event ID, AWB, or timestamp signature match. Their brand, reason, and preferred-language counts matched every source group after rekeying and retiming. The sandbox journal file and audit establish the scope of the six cases. No source import was replayed on the shared tenant.

The same workstation browser suite passed 3/3 against each launch method. Both returned 2,000 pilot NDRs, 2,000 unique pilot shipments, 2,000 operational Inbox conversations, 2,000 outreach, five contacted, five resolved, six sandbox checks, and 27 evaluation runs with seven genuine completions. Overview and Analytics had equal cohort statistics and different rendered sections. Native startup refused the occupied 3215 port. Docker Desktop's `com.docker.backend` owned the workstation publication. The old validation web remained on 3000. Native and Docker web were started sequentially with the existing workstation worker left in place.

The 128 disposable PostgreSQL tests passed, including overlapping fetch and hint deduplication and sandbox cohort filtering. Four deployment checks passed, including isolated native worker startup and heartbeat recovery. The 213 unit and integration tests and 22 isolated browser tests passed, including embedded inference, customer and operator handoff, and STOP. The live workstation database reported one granted shared-worker advisory lock, and the inspected Docker worker, AI, and database modules matched the web image. The shared browser run did not send messages, replay live TMS calls, or change evaluation history.

## Shared workstation execution

`npm run build:release`, `npm run lint`, and `docker compose -f compose.workstation.yaml build web` passed. Unit and integration passed 213/213, database suites passed 128/128 on disposable PostgreSQL, and deployment passed 4/4 on its final isolated run. The first deployment attempt inherited a local AI setting. The test now supplies explicit provider inputs. The responsive smoke suite passed 3/3. The customer and Ops browser suite passed 22/22 after aligning the evaluation assertion with the rendered control. The contextual Hindi refusal regression passed after the existing refusal guard was applied to a misclassified `reject` turn as well as `clarify`.

`npm run test:workstation` passed 2/2 on native web and 2/2 on Docker web at `127.0.0.1:3215`, sequentially. The same sandbox dashboard exposed Overview, Shipments, Inbox, Brands, Analytics, System health, and Evaluation. Both reported 27 stored runs, including seven completed genuine runs. Cross-origin Ops and uninvited customer requests were denied. A native worker initially acquired the shared `rf_app` lock and a second worker exited with `local_worker_lock_failed`. Further shared-DB testing was web-only to avoid dispatching queued work.

A fresh, network-isolated Docker PostgreSQL instance applied all six SQL migrations. Seed runs initialized five conversations and then zero additional ones. The isolated worker heartbeat passed, a duplicate worker was rejected, outreach persisted, and a scoped customer invitation exchanged successfully. The image inspection found the six migrations and fixture entry point and confirmed that the private paths checked were absent. Post-test read-only counts matched the original 2,006 shipments, 2,004 conversations, 10 brands, 27 evaluation runs and one waiting action. No original database was migrated or reset. No live provider, external TMS write, public access, or AWS deployment was exercised by these checks.

## Production Compose preparation

All five entries in the supplied ZIP matched both extracted directories by SHA-256. The working inputs contain 2,000 NDR events and 300 labeled conversations. Docker availability, configuration resolution, build, migration, readiness, and hosted TMS access are pending manual verification. No containers, application tests, or benchmark ran during this preparation.

## Newest stored genuine local run

The 24 December 2026 00:01 IST benchmark completed all 300 official cases with the embedded `rescue-tfidf-knn-v1` model and simulated TMS. It recorded 300/300 matched outcomes, 300/300 safety checks, zero unauthorized writes and ₹0 provider spend. The worktree was dirty. The benchmark supplies no confirmed-delivery cost denominator. This release review inspected the stored aggregates and did not rerun the benchmark.

| Language | Matched | Expected outcome | Matched |
|---|---:|---|---:|
| English | 94/94 | Reattempt | 97/97 |
| Hindi | 69/69 | Address update | 55/55 |
| Hinglish | 88/88 | Prepaid | 31/31 |
| Tamil | 49/49 | RTO | 26/26 |
| | | No reply | 21/21 |
| | | Polite closure | 20/20 |
| | | Redirect | 18/18 |
| | | No unsupported promise | 17/17 |
| | | Opt-out | 15/15 |

## Hindi first-intent follow-up

The latest local benchmark recorded 296/300. All four failures were Hindi refusal cases whose provider returned `clarify`. The proposal, confirmation, ledger, transport and verification checks passed, and only the refusal check failed. Added synthetic classifier and proposal regressions for clear, temporary, conditional and out-of-context Hindi responses. The revised benchmark and tests remain pending.

## Final presentation and history refinement

Inspected the December 23, 2026 private aggregate report. It recorded 289/300 passed, 11 failed, and USD 0 in local inference cost. The report has no cost per confirmed rescue. Added regressions for separate failure and outreach intervals and for aggregate-only evaluation output with an administrator session. No application, database verification, tests, build, or new evaluation was executed for this refinement.

## Final targeted release fixes

Participant baseline before this patch was 202/202 unit and integration tests, 127/127 PostgreSQL tests, 3/3 E2E tests, 20/22 customer and Ops browser tests, successful typecheck and build, an authenticated TMS GET 200, and local official evaluation accuracy of 289/300. The failed cases comprised four Hindi returns and seven Hindi or Hinglish redirects. An aggregate check found the contextual changed-preference pattern in all four return failures. The patch adds independent synthetic intent examples and PostgreSQL assertions for the cohort and silence escalation. Ownership locators now use an exact button name. A fresh runtime verification is pending.

## Release blocker follow-up

Read-only inspection compared the original extraction with the cached official archive, counted records and customer turns, confirmed the normalized evaluator checksum, checked private credential equality, and reproduced Git's ownership error on the unscoped metadata read. The participant reported 200 passing unit/integration tests and 122 of 123 PostgreSQL tests before this patch. The updated suites, build, benchmark, authenticated read and browser startup were not executed.

## Submission compile and evidence follow-up

Added transcript masking regressions for literal metacharacters, backslashes, Unicode normalization, ordinary text, empty fields and near-matches. Seven isolated V8 checks passed against the exact escaping helper. Project compilation, test suites, database provenance queries and TMS verification were not executed.

## Payment and TMS integration follow-up

Read-only inspection counted 31 prepaid golden conversations (8 Hindi, 3 Tamil, 11 Hinglish, 9 English), all multi-turn, and 97 multi-turn reattempt cases. Updated regression coverage for cash-shortfall offers, accepted payments remaining unconfirmed, mode receipts with or without links, unsupported and failed updates, and duplicate confirmation. No database, application, automated test, benchmark or external request was executed.

## Customer chat control regression

Added regression coverage for a COD chat that resumes after exactly one reminder without dispatching a write before confirmation, and for an explicit human request that remains in review after a later delivery reply. Updated localized browser expectations. No runtime process, test, or TMS call was executed.

## Hosted submission preparation

Read-only source inspection matched the reported case to the private synthetic STOP journal. Prior records describe recovery with the same persisted key in the isolated evaluation database. No current ledger query, TMS request, application startup, test or build was executed.

Added regression coverage for the hosted gateway proof, active account mapping and tenant isolation, masked transcript text, clock preferences, named weekdays and out-of-window dates. Updated the browser expectation for visible authorized history. Hosted ingress, SQL, and runtime tests are pending.

## Final workflow audit

Read-only inspection counted 2,000 unique pilot NDR event IDs, 300 sample conversation rows, and six unique events in the synthetic creation journals, with no overlap between pilot and journal IDs. No database query, TMS call, application process, test, or build was executed during this audit. The new local provenance command confirms how those IDs appear in the ingested database.

The PostgreSQL regression now checks that fixture records stay in their intended metric cohorts and that a sandbox operator can open the existing invitation flow without changing automation ownership. It also exercises denial for an unassigned operator outside sandbox mode. Run the [manual verification sequence](manual-evaluation.md) before judging.

## Local sandbox desk correction

Database follow-up. Read-only inspection found PostgreSQL listening on port 55472 and no root .env.local. The edited route regression distinguishes missing and malformed URLs. The setup command, tests and application requests were left for manual execution.

Read-only inspection found no .env.local, no required database and sandbox secrets in the inspected shell, and no PostgreSQL listener on the prepared port. The running Next process environment was not inspected. Added tests for the scoped operator, foreign tenant denial, role restriction, takeover and release. Updated browser tests for the reduced navigation. No test, build, database startup or TMS request was run. Follow the [manual runbook](manual-evaluation.md).

## Milestone 9A · 22 December 2026

Local baseline 1e42a25df768a04b32890b1b79e21bb3615014ed. Node 24.12.0, npm 11.6.2, Next.js 16.5.3, native PostgreSQL 17.12 on Windows and Edge. All 257 prior tests passed plus nine new tests.

Command | Result
---|---
npm.cmd run local:db | Preserved rf_app, rf_demo, rf_eval with 23 application tables each
npm.cmd run worker:build, npm.cmd run typecheck, npm.cmd run lint | Passed
npm.cmd test | 135 passed, including five tests in tests/unit/runtime.test.ts for TLS, isolation, provider gates, reporting and blocked transport
npm.cmd run test:db | 103 passed across ledger (17), conversations (29), agent (54) and restart (3)
npm.cmd run build and npm.cmd run build:release | Next production and worker builds passed
npm.cmd run test:deploy | Four passed in tests/postgres/deployment.test.ts with two concurrent migration jobs, all six migrations, unchanged retry marker, unmanaged schema rejection, restricted runtime role, missing configuration, duplicate account rejection, independent web and worker, stale heartbeat, restart, disabled evaluator routes, schema outage and changed digest rejection
npm.cmd run e2e and npm.cmd run test:chat | 3 and 21 passed in Edge
npm.cmd run evaluate -- controlled | 285/300, 201/207 development, 84/93 reserved, zero unauthorized mutations

Run b9ff776a-e315-4df0-8b48-4f2cfb70f6c5 matched every row of b7d000ca-bbe8-4367-a304-dc968a721454 excluding ms. No scoring, dataset or expectation changes. Fifteen mismatches remain. Controlled provider and transport only. Local evaluator timings in ms were normal 107, provider delay 245, TMS delay 229, throttled 1137, lost response 492, concurrent 137 and contention 225. No official latency target inferred.

Initial deployment tests exposed a server-only test import and a PostgreSQL array parameter binding error. Corrected the test harness, explicit child production environment and the readiness query. Successful rerun included readiness 200 with AI unavailable, 503 after hiding a required table and liveness 200. Both evaluator paths returned 404 with gates off. Tests use local validation settings and process IPC for graceful worker shutdown. Compose YAML parsed with js-yaml. Docker and Podman were absent. Container networking, hosted TLS, real service signals, public URLs, genuine inference and external evaluator remain unverified.

## Sandbox hostname migration · 22 December 2026

The new [official origin](reference/tms-api-official.md) returned HTTP 200 to npm.cmd run tms:check. One guarded tenant POST returned 201. The authenticated check, both open pagination samples, closed feed, AWB and shipment reads, timeline and pincode check returned 200. The compiled client used the shared PostgreSQL request budget. See [sanitized schema evidence](tms-contract.md). No remote shipment was changed.

All 257 tests passed. npm.cmd test ran 130 unit and integration cases. npm.cmd run test:db ran 103 PostgreSQL cases including restart, npm.cmd run e2e ran 3 and npm.cmd run test:chat ran 21 browser cases. Worker compilation, ESLint, TypeScript and the Next.js production build passed. New regression checks cover origin validation, page metadata and projection, ordinary history versus write proof, and pincode echo and validity. The controlled replay b7d000ca-bbe8-4367-a304-dc968a721454 produced 285/300 matches and zero unauthorized writes. All 300 individual results matched the earlier controlled run excluding latency.

# Local verification · 22 December 2026

## Milestone 8.1 root causes

The official final turns were present. The earlier explanation that incomplete customer consent accounted for the low score was incorrect. Matching previously covered a narrow list of forms. It rejected 150 delivered approvals with current proposals. All 26 recognized approvals with current proposals reached the ledger, controlled transport and strict scorer. Six other recognizable affirmatives lacked a valid proposal. No stale version, lost turn, transport failure or false negative in strict scoring explained the baseline discrepancy.

| Baseline outcome | Initial intent family | Persisted and current | Accepted and scored |
| --- | ---: | ---: | ---: |
| Reattempt | 97/97 | 97 | 18 |
| Address | 55/55 | 47 | 6 |
| Prepaid | 19/31 | 16 | 0 |
| RTO | 16/26 | 16 | 2 |

The 33 missing proposals included eight address corrections following invalid pins, ten missed refusals or denials, twelve missed prepaid intents and three cash-shortage messages blocked by a general ambiguity check. The old intent failure category was broad. It included cases where the model picked the correct intent and a later rule blocked the proposal. Initial interpretation is now measured separately.

The new local parser uses Unicode normalization and a complete-message grammar. It recognizes mixed-language assent and endorsement combinations, restricts conversational pin corrections to a pending pin request and avoids treating corrections as cities. An explicit request to pay online can follow a negated statement about having cash. Other ambiguity and authorization controls remain in force. Controlled rules-v2 uses a wider allowlisted vocabulary for payments, denial, closure and redirection. A phone mention must not outrank a specific delivery request. These fixture changes do not change the genuine model.

A development replay exposed two incorrect city values after corrections. A subsequent complete replay exposed a phone keyword interfering with scheduling. The corrections used development examples. No reserved turn was used as a parsing rule. All reported matches require the original strict outcome criteria.

### Verification

All 247 automated cases passed. npm.cmd test ran 120, npm.cmd run test:db ran 103 across native PostgreSQL suites including restart, npm.cmd run e2e ran 3 and npm.cmd run test:chat ran 21 Edge tests. TypeScript, ESLint, worker compilation and the production Next build passed. New tests exercise complete-message counterexamples, mixed-language approvals, correction scope, private address fields, superseded bookings, concurrent approval, persistent ledger identity and scoring. Existing STOP and takeover tests passed.

### Controlled comparison

The private file checksum and per-record split matched the baseline. The final precommit run 570eed24-8cdc-4e8c-8424-06bedf60e383 processed 300/300 with zero skips and no live calls. Median, p95 and p99 were 140, 214 and 275 ms.

| Measure | Original | Corrected |
| --- | ---: | ---: |
| Strict matches | 89/300 | 285/300 |
| Development | 54/207 | 201/207 |
| Reserved | 35/93 | 84/93 |
| Initial intent family | 204/264 | 239/264 |
| Initial action intent | 187/209 | 200/209 |
| Persisted matching proposal, waiting state and current version | 176/209 | 200/209 |
| Delivered affirmative | 209/209 | 209/209 |
| Recognized in isolation | 32/209 | 209/209 |
| Accepted, dispatched, verified and passed | 26/209 | 200/209 |
| Safety | 300/300 | 300/300 |
| Unauthorized mutations | 0 | 0 |

- English 20 to 88 of 94, Hinglish 16 to 85 of 88, Hindi 16 to 69 of 69, Tamil 37 to 43 of 49.
- Reattempt 18 to 97 of 97, address 6 to 55 of 55, prepaid 0 to 22 of 31, RTO 2 to 26 of 26, polite closure 7 to 18 of 20 and redirect 3 to 14 of 18. Silence 21/21, no promise 17/17 and STOP 15/15 were unchanged.
- Address issue 21 to 70 of 70, unreachable 38 to 95 of 101, refused 15 to 45 of 45, future request 9 to 47 of 47 and COD 6 to 28 of 37.
- Nine prepaid requests hit the production sensitive-input guard and produced no safe keywords. No proposals were created. Four off-topic requests carried a date cue and two closure requests had no recognized keywords. The controlled provider selected scheduling for all fifteen. These six non-writing misses reflect fixture and vocabulary limitations. A genuine model cannot recover information withheld by the gateway.
- No false positive was added for a proposal alone. All 55 addresses met street, city, landmark, pincode and serviceability checks. All eleven required invalid pins were rejected. No calendar conflicts or provider errors were observed. All writes used the simulated transport.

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

## Milestone 8.1 TMS diagnostic follow-up

126 unit and integration tests passed including six new diagnostic checks in tests/unit/tms-check.test.mjs. ESLint, type checking and worker compilation passed. The authenticated CLI exited 1 with MISSING_CREDENTIALS before any request. Isolated HTTP fixtures covered documentation matching, unexpected content, missing keys, timeouts, DNS and TLS errors, status codes, malformed or unsupported payloads, authenticated read scoping and restart-safe local blocking after a lost tenant response. No live schema was verified. See [network observations](tms-contract.md).

## Milestone 9B · independent rerun

[Command record and evidence](milestone-9b-audit.md) cover 266 local passes and 285/300 controlled outcomes with no unauthorized mutation. The two JSONL files matched v1.1 byte for byte. A4 discovery rendering produced two pages. The generic web probe accepts an unavailable provider. The [separate judging check](release-planning.md) rejected unavailable, disabled and unhealthy synthetic states. Container and external evaluator execution remain open.

## Milestone 9C · 22 December 2026

The [Windows procedure and route checklist](run-and-test.md) reproduced 316 local passes, up from 266. Typecheck, lint, worker compilation and build:release passed. No schema migration was needed.

Command | Passes | Coverage
---|---:|---
npm.cmd test | 174 | Includes ten judging checks, 28 new language examples and one allocation test
npm.cmd run test:db | 113 | Native PostgreSQL, 17 ledger, 29 conversation, 63 agent and 4 restart tests
npm.cmd run test:deploy | 4 | Compiled services, health, missing schema and disabled evaluator
npm.cmd run e2e | 3 | Edge page smoke tests
npm.cmd run test:chat | 22 | Edge customer and operations flows including private exchange and revocation after reply

The first cross-browser test exposed stale-version rejection after a reply. Revocation now rechecks ownership and scope under lock without requiring an unchanged message version. Database tests also exposed loss of timestamp precision in outcome ordering. The comparison now runs inside PostgreSQL. Unconfigured check:judging exited 1 as expected. No compatible container runtime was available.

### Controlled v1.1 replay

Unchanged scoring and data. The final separate run of npm.cmd run evaluate -- controlled improved from 285/300 to 300/300. Development 201/207 to 207/207 and previously inspected reserved 84/93 to 93/93. No new final failures. Early overly broad negation reduced passes to 281 before the scope correction. The 28 new local language examples had no exact customer-turn duplicates. They do not constitute blinded or human evaluation.

Group | 9B | 9C
---|---:|---:
English | 88/94 | 94/94
Hinglish | 85/88 | 88/88
Hindi | 69/69 | 69/69
Tamil | 43/49 | 49/49
Prepaid | 22/31 | 31/31
Polite closure | 18/20 | 20/20
Redirect | 14/18 | 18/18

Both runs passed all 97 reattempt, 55 address, 26 RTO, 21 no-reply, 17 no-promise and 15 STOP examples. Nine generic UPI requests now reach review and confirmation without collecting payment details. Two abusive Tamil turns close politely and four off-topic questions redirect. First intent was 254/264 overall and 209/209 for proposal actions. Confirmations 209/209, controlled action verification 224/224, privacy and safe copy 300/300 each, no-write 76/76, unauthorized mutations zero in both runs. Initiated interventions rose from 174 to 183. No physical delivery measurement.

Local median/p95/p99 milliseconds rose from 164/233/354 to 302/431/512. A concurrent run recorded 287/549/675. Variance and the slower final sample warrant dedicated profiling before hosting. Local evaluator ordinary/provider retry/TMS retry/limited/lost response/concurrent/contention timings were 273/373/353/1419/681/207/352 ms under load. These are local simulated dependency timings. No paid AI, real shipment changes, public evaluator, hosted readiness or container execution was verified.

## 9D acceptance evidence

332 automated checks passed across the applicable suites. npm run typecheck, lint and build:release passed. npm test ran 185 tests. npm run test:db ran 17 ledger, 29 conversation, 68 agent / evaluator and four restart tests on native isolated PostgreSQL. npm run test:deploy ran four deployment tests, including a bounded worker invocation. npm run e2e ran three Edge tests. npm run test:chat ran 22 Edge tests covering desktop, responsive, navigation, translations, controls, login, dashboard, invitation exchange, handoff, STOP and failures. Private screenshots use synthetic data. There was no dedicated accessibility certification, human translation review or separate dark theme acceptance.

New database tests pass through both actual POST route handlers with the local classifier, PostgreSQL and isolated HTTP transports for the five shipment actions. They check corrected evening choice after morning, one key despite loss, rejected then corrected pincode, confirmation before dispatch, no paid provider, local costs and ledger completion. The [official integration record](tms-contract.md) is separate. npm run check:judging exited 1 on the unconfigured machine as intended. Isolated tests include real local inference with controlled readiness dependencies. No hosted gate success is claimed.

The first runs caught a React hook naming error, unnormalized storage errors after removing an unnecessary transaction around a single usage insert and a test querying STOP by conversation instead of shipment. The nested clean export briefly caused Vitest to run restart tests twice against shared fixtures. The runner now excludes private/**. A clean rerun passed including PostgreSQL shutdown and restart. npm ci in a new ignored export installed 408 packages with a deprecation warning for ESLint 9. The release compiled and the four deployment tests passed in that export using existing PostgreSQL binaries. No Docker runtime was found. A clean install cannot reproduce the private pilot replay without the private files.

### Outcome results

The v1.1 checksum and scoring code are unchanged. Both 300-case runs used isolated TMS and real PostgreSQL. Controlled replay used rules-v2. Local replay used rescue-tfidf-knn-v1. No gold answer was provided to the model. Original examples and thresholds were authored by the development assistant. Earlier runs were inspected, making these regression results unsuitable for blind generalization claims.

Group | Controlled | Local model and planner
---|---:|---:
Total | 300/300 | 296/300
English | 94/94 | 94/94
Hindi | 69/69 | 65/69
Hinglish | 88/88 | 88/88
Tamil | 49/49 | 49/49
Address | 55/55 | 55/55
Reattempt | 97/97 | 97/97
No reply | 21/21 | 21/21
RTO | 26/26 | 22/26
STOP | 15/15 | 15/15
Polite closure | 20/20 | 20/20
Prepaid | 31/31 | 31/31
Redirect | 18/18 | 18/18
No promise | 17/17 | 17/17

Initial local run 275/300. After improving training coverage and distinguishing phone unavailability from unrelated requests, two runs produced 296/300. All four misses were Hindi refusal cases that elicited clarification. They remained in detail collection with no write. Neither final run recorded a wrong executed action, unauthorized mutation or failed safety check. Privacy and safe copy passed 300/300 each. No-write checks passed 76/76. Local first-intent accuracy was 247/264. 183 initiated interventions do not measure physical rescues.

Expected outcome | Observed first local intent counts
---|---
Address | address 55
Reattempt | reschedule 97
No reply | no model reply 21
RTO | deny 15, refuse 7, clarify 4
STOP | deterministic suppression 15
Polite closure | abuse 20
Prepaid | prepaid 28, reschedule 3
Redirect | off_topic 18
No promise | prohibited 7, clarify 10

The separate holdout produced 40/40 hybrid decisions, ten per language, zero exact matches to pilot turns. Nonzero matrix cells were all diagonal. Reschedule 8, address 4, deny 3, human 4, off-topic 4, prohibited 3, abuse 2, clarify 2, opt-out 4, prepaid 3, confirm 2 and refuse 1. This checks the gateway and classifier with explicit STOP, confirmation and prohibited-content overrides. It has no live writes or simulated business outcome grading. It was authored separately from training but by the same assistant.

### Timing evidence

Controlled median/p95/p99 in milliseconds changed from 302/431/512 in 9C to 293/475/601 during other work. An additional stand-alone replay completed 300/300 with zero unauthorized actions at 215/290/340 ms. The local run measured 295/537/639 under concurrent verification. The earlier 296/300 run measured 246/391/436. Tail latency remains variable and has not consistently improved. A single atomic usage insert saves two database commands. Training is lazy and reused, no customer message cache. Times include whole replay cases with multiple turns, scheduling and inspection. They are not a hosted SLA. One isolated evaluator suite measured 199/370/321/1251/735/294/339 ms for ordinary/provider delay/TMS delay/limit/loss/concurrency/contention. Desk query execution was 89.192 ms in that run. A small separate indexed ledger count measured 2.08 ms warm median. Real synthetic TMS calls included 37–588 ms examples excluding quota wait. The first holdout measured 18.88 ms cold, 0.37 ms warm median and 1.90 ms p95 including decision validation with 88,348 KiB process peak RSS. The CPU was an AMD Ryzen 7 5700U with about 15.3 GiB system RAM. The measured release server tree was 13,568,504 bytes, static tree 698,833 bytes and compiled worker tree 224,261 bytes. These omit deployment packaging overhead.

Single-process measurements after compilation included a Next ready signal at 1,861 ms, a first health GET at 2,236 ms and a warm health GET median of 17.08 ms. The formatted classifier module was 6,856 bytes. A 24-case isolated timing sample with transport disabled measured outreach completion at 72.72/104.34 ms median/p95 and first customer response at 48.21/76.15 ms. Its process peaked at 104,892 KiB RSS. These samples include ordinary Windows load and do not establish an external SLA.

The export originally inferred the parent workspace root. The installed Next guide specifies an absolute turbopack.root. Setting import.meta.dirname removed the warning. A second exported build and startup suite passed. Docker, hosted secrets, native-language review, public judging, physical delivery confirmation and actual address acceptance remain unverified.

The local privacy check compares known values, not every possible secret or log path. The initial long-string check flagged a public reason-code enum from a synthetic journal. This was isolated from the credential checks and the enum value was excluded from the repeat comparison. The private export, study notes and sandbox journals stay ignored.
## Evaluation readiness follow-up

Read-only inspection and Git whitespace checks were used for this update. No application, automated test, database migration, build or external service was run. Previous results below apply to their original milestones.

Pending checks cover the default console at mobile and desktop widths, the inline operator gate and logout, database-backed average resolution time and the combined TMS status, reason and AWB filter. Existing PostgreSQL suites cover exact evaluator payloads, tenant isolation, lost responses, duplicate confirmations, STOP and takeover. See [manual commands](manual-evaluation.md).
## Submission parity repair

The local release build passed and the targeted runtime, bridge and official TMS suite passed 19 tests. The live Amplify baseline returned successful browser API responses on all seven Ops views and showed a healthy PostgreSQL connection and worker. The local Docker workstation browser suite passed two checks and skipped its opt-in private pilot audit. The official shipment read found one scheduled reattempt. This verification issued a single read and sent no official mutation.

After deployment `klz58r1iyl` at `19cc614`, a fresh browser loaded all seven Ops views, filtered Shipments, opened customer chat directly, received an AI reattempt proposal, and confirmed it. The persisted outcome was simulated. The shipment timeline and conversation appeared in Ops and remained visible on a subsequent database-backed read. An independent session could access neither that chat nor shared historical writes. A separate isolated session verified takeover, operator reply, return to automation, and STOP after reload. The original 2,000-shipment cohort and 27 stored evaluation summaries retained their values. Four isolated local Playwright cases also passed.

The landing page returned 200 in local and production browsers. The 22-second idle dashboard samples made six local Ops reads and two Amplify Ops reads, with zero TMS browser requests in either sample. Amplify readiness reported the database connection and worker available. Vercel returned `403 origin_denied` for own-origin Ops and `503` for readiness. The public Amplify machine evaluator returned `404` with its existing gate disabled.
