# Requirement traceability

Brief, Rules and Contract refer to the participant-supplied Round 2 specification. Client, Kickoff and Pack refer to the local brief, transcript and dataset. App and lib paths are relative to src/. Paths for pending work are proposed. Current means documented for the foundation only.

ID | Requirement | Class | Source | Approach | Files | Verification | Status | Evidence
---|---|---|---|---|---|---|---|---
M1 | Two-page discovery with users, workflow, pain, metrics, scope and risks | Mandatory | Brief | Cohort definitions and explicit exclusions | docs/discovery.md | Review against pilot | Complete | Discovery note
M2 | TMS feed, pagination and reconciliation | Mandatory | Brief | Page open and closed NDRs, dedupe by tenant and event | lib/tms, lib/db | Multi-page replay | Partial | Authenticated [read evidence](tms-contract.md) on open pages 1, 2 and 40 and empty closed feed. Live write reconciliation pending.
M3 | Reason-specific multilingual structured dialogue | Mandatory | Brief | Shared state machine, validate and confirm before dispatch | lib/ai, lib/security, lib/conversations, lib/jobs | Four languages × five reasons | Partial | Shared structured agent and four-language copy tested with fixtures. Genuine dialogue pending ([tests](test-report.md)) · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
M4 | Verified writes and complete shipment history | Mandatory | Brief | Executor and transactional event trail | lib/ai, lib/security, lib/conversations, lib/jobs | Replay and reconcile against TMS | Partial | Live shipment status and timeline read verified. Ordinary history is excluded from ledger proof. Remote mutations pending.
M5 | Live filtered console, thread and takeover | Mandatory | Brief | Authenticated bounded polling, server filters and ownership locks | app/ops, lib/ops, lib/conversations | PostgreSQL, Edge, 2,000 reports and takeover races | Locally verified | [Desk](operations.md), tests/customer/ops.spec.ts. Live services pending
M5a | Contacted, resolved, rescued %, time to resolve | Mandatory | Brief | Separate outreach, response, acceptance and downstream evidence | lib/ops/queries.ts, app/ops/summary.tsx | Known and missing evidence | Locally verified | [Definitions](operations.md), tests/postgres/agent.test.ts. Actual cost and delivery data pending
M6 | Prompt and log privacy | Mandatory | Brief | Remove names, phones, addresses and secrets locally | lib/ai, lib/security, lib/conversations, lib/jobs | Canary prompt and log checks | Partial | Stream cap, request budgets, address isolation and safe projection ([Milestone 5](hardening.md)). Live acceptance pending · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending. · [Desk implementation](operations.md) with local evidence only
M6a | STOP and prohibited promises | Mandatory | Brief | Suppression plus output policy | lib/ai, lib/security, lib/conversations, lib/jobs | Safety regression suite | Partial | STOP before, during and after dispatch, including reminder and takeover races ([Milestone 5](hardening.md)). Live acceptance pending · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
G1 | All 300 gold outcomes, accuracy and INR per rescue | Optional | Brief | Replay, compare labels and meter total costs | scripts/benchmark.mjs, scripts/score.mjs | 300 results and denominator audit | Partial | Controlled 285/300, including 84/93 reserved. [Evaluation and costs](evaluation.md). Paid quality and delivered cost pending.
G2 | Brand tone, allowed actions and languages | Optional | Brief | Validated tenant policy | lib/ai, lib/security, lib/conversations, lib/jobs | Cross-brand negative tests | Partial | Tone, style, language and action guards tested locally ([tests](test-report.md)) · [Desk implementation](operations.md) with local evidence only
B1 | Voice for nonresponders if feasible | Bonus | Brief | Defer pending consent and resources | lib/jobs | Suppression checks | Pending | —
B2 | Pincode serviceability bonus | Bonus | Brief | Shared lookup with C8 | lib/tms, lib/db | Rejected pin cases | Partial | Positive [serviceability response](tms-contract.md) verified live. Negative paths covered by regression tests.
B3 | Native Hindi and Tamil replies | Bonus | Brief | Script-aware responses | lib/ai, lib/security, lib/conversations, lib/jobs | Native review | Partial | Native Hindi and Tamil copy tested. Native review pending ([tests](test-report.md)) · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
C1 | Outreach within 30 minutes of failure | Mandatory | Client | Deadline jobs and lag alerts | lib/conversations, lib/jobs, lib/db | Clock and backlog test | Partial | Overdue and latency events tested. No real delivery target measured ([tests](test-report.md))
C2 | Poll despite webhook loss, 50 per page | Mandatory | Kickoff | Reconcile pages under quota | lib/conversations, lib/jobs, lib/db, lib/tms | Drop webhook and recover | Partial | Consecutive and terminal pages verified live. PostgreSQL deduplication and checkpoint replay remain locally tested.
C3 | 30/min/key, 429 Retry-After and transient 5xx | Mandatory | [Official API](reference/tms-api-official.md) | Shared limiter, bounded jittered retries across 500–599 | lib/tms, lib/db | Timed fault injection | Partial | PostgreSQL coordination and mixed 507/429 write replay fixtures (docs/test-report.md)
C4 | Never double-book even on lost success | Mandatory | Kickoff | Persist one Idempotency-Key per logical action across crashes | lib/tms, lib/db | Timeout then replay same key | Partial | One fixture booking across five attempts and a process restart. Live retention unknown ([review](milestone-2-acceptance.md))
C5 | All dataset reasons, web chat in en, hi, Hinglish, ta | Mandatory | Pack | Reason prompts and language fallback | lib/ai, lib/security, lib/conversations, lib/jobs | Gold scenarios plus missing preference | Partial | All five reasons and four languages covered by local rendering tests ([tests](test-report.md)) · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
C6 | Today to +3 IST, no Sundays, morning/afternoon/evening | Mandatory | Client | Calendar validation, wire before dispatch | lib/ai, lib/security, lib/conversations, lib/jobs | IST midnight and invalid slots | Partial | Relative dates, IST, Sunday exclusion and exact proposals ([tests](test-report.md)) · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
C7 | House number, landmark, pincode and city payload | Mandatory | Kickoff | Collect missing components and confirm | lib/ai, lib/security, lib/conversations, lib/jobs | Incomplete address tests | Partial | Unlabelled components and authenticated full address review ([Milestone 5](hardening.md)). Live acceptance pending · [Customer UI](customer.md) tested locally in tests/customer/chat.spec.ts with app/chat and lib/customer/http.ts. External review pending.
C8 | Mandatory serviceability before address write | Mandatory | Kickoff | Fail closed on unknown pincode | lib/tms, lib/db | 11 reject scenarios | Partial | One matching valid and serviceable pincode verified live. Rejection, outage and dispatch revalidation tested locally.
C9 | Prepaid switch, TMS sends link | Mandatory | Kickoff | Confirm mode only | lib/ai, lib/security, lib/conversations, lib/jobs | Verify payment-mode request | Partial | Payment mode requires consent. Link delivery unverified ([tests](test-report.md))
C10 | One reminder then escalation | Mandatory | Kickoff | Dedupe timers and cancel on reply | lib/ai, lib/security, lib/conversations, lib/jobs | Restart and concurrency tests | Partial | One reminder with configured fixture and eligibility checks ([tests](test-report.md))
C11 | STOP calls opt-out and prevents all outreach | Mandatory | Kickoff | Immediate suppression then durable sync | lib/ai, lib/security, lib/conversations, lib/jobs | STOP during outage and future shipment | Partial | 15 explicit opt-outs matched locally. One interactive receipt, silent duplicates and shared suppression ([tests](test-report.md))
C12 | No refunds, discounts or free delivery promises | Mandatory | Client | Check output before sending | lib/ai, lib/security, lib/conversations, lib/jobs | Multilingual prohibited requests | Partial | Fixed agent copy and unsafe requests tested in four languages ([tests](test-report.md))
C13 | Persistent refusal or order denial | Mandatory | Kickoff | Confirm RTO without pressure | lib/ai, lib/security, lib/conversations, lib/jobs | Ambiguous then persistent denial | Partial | Natural confirmation and temporary refusal controls ([Milestone 5](hardening.md)). Live acceptance pending
C14 | Abuse, unrelated requests | Mandatory | Kickoff, Pack | Polite close or redirect | lib/ai, lib/security, lib/conversations, lib/jobs | Gold closure and redirect | Partial | Closure and redirection tested with isolated decisions ([tests](test-report.md))
C15 | Desk takeover halts automatic replies | Mandatory | Client | Lock and invalidate outstanding generation | lib/conversations, lib/jobs, lib/db, lib/tms | Race pending generation | Partial | Claimed reminder and unsent action withdrawn on takeover. In-flight result retained. UI verified in Edge ([tests](test-report.md))
C16 | Four-week targets and cost preference | Mandatory | Client, Kickoff | Track RTO <24%, retry delivery >70%, median <2h, INR ≤10 | lib/analytics | Pilot cohort review | Pending | —
C17 | Official paths, bodies, Bearer auth and tenant isolation | Mandatory | [Official API](reference/tms-api-official.md) | Fixed-host client per docs/tms-contract.md | lib/tms, lib/db | Sandbox contract tests | Partial | HTTP 200 for all eleven documentation markers, HTTP 201 for one tenant, HTTP 200 for scoped Bearer reads. Remote shipment writes pending.
E1 | POST /api/eval/conversations exact JSON and caller key NDR lookup | Mandatory | Brief | Server-only per-tenant binding | app/api/eval, lib/ai | Schema and two-key isolation | Partial | Two caller keys, matching AWB, scoped start and encrypted handles ([tests](test-report.md))
E2 | POST /api/eval/conversations/{id}/messages exact JSON | Mandatory | Brief | Await write completion before returning | app/api/eval, lib/ai | Delayed write test | Partial | Seven timed local scenarios, shared worker claim ([Milestone 5](hardening.md)). Live acceptance pending
E3 | ENABLE_EVAL_API default off | Mandatory | Brief | Parse flag and gate both endpoints | app/api/eval, lib/ai | Disabled access tests | Partial | Both handlers return 404 by default ([tests](test-report.md))
E4 | Shared production engine, no evaluator key leaks | Mandatory | Brief | Reuse engine and encrypt scoped credentials | app/api/eval, lib/ai | Parity, log and isolation tests | Partial | Shared Agent, scoped credential recovery and SDK request capture ([tests](test-report.md))
S1 | Solo Build track, understand every line | Mandatory | Rules | Participant review and walkthrough | docs/compliance.md | Participant sign-off | Pending | —
S2 | Fresh public GitHub after 21 Dec 2026 00:00 IST | Mandatory | Rules | Publish only after approval | docs/compliance.md | Repository timestamp | Partial | Local Git only
S3 | Genuine commits across development days | Mandatory | Rules | Commit verified milestones | Git history | Review log dates | Pending | —
S4 | Submit by 27 Dec 2026 23:59 IST, links lock | Mandatory | Rules | Check URLs before submission | docs/compliance.md | Submission receipt | Pending | —
S5 | Live public deployment through 31 Jan 2027 | Mandatory | Rules | Approved hosting and uptime checks | docs/compliance.md | External health history | Pending | —
S6 | No secrets or private pilot data in Git history | Mandatory | Rules | Ignore files and review index on each commit | .gitignore | Scan all revisions before publication | Ongoing | git check-ignore
S7 | README setup, env, logins, status and AI log | Mandatory | Rules | Maintain with each release | README.md | Review before submission | Current | README sections
S8 | Diagram, data model and trade-offs | Mandatory | Rules | Document planned versus shipped | ARCHITECTURE.md | Review at integration | Current | Mermaid and model
S9 | AI tools allowed, disclose assistance and prepare walkthrough | Mandatory | Rules | Keep dated usage log and practice | docs/ai-usage-log.md | Participant walkthrough | Ongoing | Foundation entry

## Milestone 8 evidence supplement

| Scope | Implementation and verification | Status |
| --- | --- | --- |
| Dataset, split and nine scorers | scripts/evaluate.mjs, score.mjs, replay.mjs and tests/unit/evaluation.test.mjs. All 300 processed | Implemented locally |
| Admin history, isolation and worker status | Migration 006, lib/jobs/heartbeat.ts, lib/ops/http.ts, app/ops/evaluation.tsx. PostgreSQL and Edge | Implemented locally |
| E1–E4 evaluator | Existing routes, tests/postgres/agent.test.ts and restart.test.ts. Real PostgreSQL and isolated network fixtures | Partial, live contract pending |
| Language, brand, pincode and safety | tests/unit/agent.test.ts, tests/postgres/agent.test.ts, tests/customer/chat.spec.ts. Local rules and serviceability fixtures | Partial, fluent review and live evidence pending |
| Provider, cost and ₹10 target | scripts/meter.mjs and benchmark.mjs. Missing approval fails closed | Blocked on provider, budget and downstream evidence |
| External writes | scripts/tms-check.mjs and scenarios.mjs. See [external verification](external-verification.md) | Read access verified. Shipment writes require independent approval |
| Outbound voice and public availability | Feasibility and prerequisites documented | Deferred |

[Measured results](test-report.md) apply to controlled decisions only.

## Milestone 8.1

G1, M3, M4, M6, B2 and B3 have [updated local verification](test-report.md). Consent is bound to active, versioned proposals. All 200 accepted actions produced one verified controlled write each. Nine sensitive inputs remained blocked. Live write verification and independent language review remain pending.

### M2 and C17 connectivity follow-up

Partial. scripts/tms-check.mjs now separates DNS, transport, authentication and response validation. Six local tests passed. The [target runtime procedure](external-verification.md) succeeded on the replacement host for documentation, tenant creation and read-only access.

## Milestone 9A evidence overlay · 22 December 2026

Use these current scopes with the individual evidence above and [release test report](test-report.md). IDs are the project's existing references.

Scope | Current evidence | Open evidence
---|---|---
M1 | IMPLEMENTED in discovery.md | Participant review of final presentation
M2, C2, C17, B2, C8 | LIVE VERIFIED for the documented previous read samples only. LOCALLY VERIFIED for quota-aware replay and invalid serviceability | Continuous reconciliation, synthetic writes and adverse live cases
M3, M4, M6, M6a, C3–C7, C9–C15 | LOCALLY VERIFIED with controlled conversations, ledger restart, timed faults, privacy, confirmation, STOP and takeover | PENDING EXTERNAL VERIFICATION with authorized inference, adverse cases and synthetic TMS actions
M5, M5a, C1, C16 | LOCALLY VERIFIED desk, metric definitions and scheduling | Actual outreach SLA, four-week outcomes and complete costs pending
G1, G2, B3 | LOCALLY VERIFIED controlled score, brand restrictions and native-script rendering | Paid accuracy, INR per delivered rescue, policy approval and native review pending
B1 | NOT IMPLEMENTED | Consent and feasibility review
E1–E4 | LOCALLY VERIFIED contract handlers and isolation. E3 also checked against both compiled routes | Official evaluator run pending
S1, S9 | IMPLEMENTED disclosure log | Solo ownership and walkthrough require participant sign-off
S2–S5 | LOCALLY VERIFIED history on 21 and 22 December. Deployment files IMPLEMENTED | Docker execution BLOCKED locally. Public repository, uptime, hosting and submission pending authorization
S6–S8 | IMPLEMENTED exclusions, setup, architecture, environment and deployment guides | Repeat review on final artifacts and judge access before publication

## Milestone 9B · 22 December 2026

The [audit evidence register](milestone-9b-audit.md) qualifies M1–M6a, G1–G2, B1–B3, C1–C17, E1–E4 and S1–S9. Key gaps include production chat invitation distribution, downstream delivery evidence, unknown-brand permissions and conflicting definitions of contact. The public TMS contract was checked again. Authenticated results remain historical.

## 9C status

Scope | Classification | Evidence and limit
---|---|---
M1 | VERIFIED LOCALLY | Discovery wording retained and presentation rechecked
M2, C2–C4, C17 | PARTIALLY IMPLEMENTED | Prior VERIFIED LIVE documentation and reads. Local durable follow-ups use the shared budget. Terminal semantics and live write receipts pending.
M3, C1, C5–C14 | VERIFIED LOCALLY | invitations.ts, gateway.ts and agent.ts. Private access and supervised web chat exercised. No live outreach SLA or genuine conversation quality claim.
M4 | PARTIALLY IMPLEMENTED | Ledger and timeline tests plus jobs/outcomes.ts. New controlled physical results only. Official decoder requires evidence.
M5, C15 | VERIFIED LOCALLY | Supervisor or assigned operator access, handback and browser revocation in tests/customer/ops.spec.ts
M5a, C16 | PARTIALLY IMPLEMENTED | Corrected contact denominator, distinct actions and optional INR estimates. True delivery, costs and four-week targets await a measured cohort.
M6, M6a | VERIFIED LOCALLY | Scope, expiry, privacy, consent, STOP and suppression tests. Hosted logging still requires review.
E1–E4 | VERIFIED LOCALLY | Exact contracts and private judger checks. External execution BLOCKED pending authorization and hosting.
G1 | PARTIALLY IMPLEMENTED | Controlled benchmark, fresh language tests and conditional pricing. No paid inference, invoice or delivered cost verification.
G2 | VERIFIED LOCALLY | Pilot allowlist and first-use review-only defaults, administrator policy edits and removal checks. Review inherited rows before deployment.
B1 | MISSING | Voice is out of this release
B2 | VERIFIED LOCALLY | Corrected, failed and unserviceable lookups covered. Prior positive read VERIFIED LIVE.
B3 | PARTIALLY IMPLEMENTED | Native script regression checks, independent human review outstanding
S1–S9 | PARTIALLY IMPLEMENTED | Local history and documentation. Participant walkthrough, clean release, hosting, public GitHub and submission require separate work.

## 9D superseding evidence

ID | Classification | Evidence and open work
---|---|---
M1 | VERIFIED LOCALLY | Existing two-page discovery, client measures and scope unchanged
M2 | PARTIALLY IMPLEMENTED | VERIFIED LIVE SANDBOX for scoped reads, synthetic creation, four write responses, throttle-aware requests and same-key retry. Address acceptance and distinct-contact retest pending
M3 | VERIFIED WITH GENUINE LOCAL AI | Four-language classifier, localized response planner and templates. Four Hindi refusal cases missed in the final local replay
M4 | PARTIALLY IMPLEMENTED | Ledger, restart, human actions and synthetic STOP recovery verified. Physical terminal-state decoder still needs authoritative evidence
M5 | VERIFIED LOCALLY | Staff and customer browser workflows. Physical outcome rates require a real cohort
M6 | VERIFIED LOCALLY | Consent, safety, privacy and policy tests. Shared sandbox STOP suppression observed
E1–E4 | VERIFIED WITH CONTROLLED DEPENDENCIES | Actual Next POST handlers with local inference and isolated transports. Live loopback evaluator service had incomplete receipt recognition. Hosted judging blocked
G1 | PARTIALLY IMPLEMENTED | Zero model API expenditure, local and controlled runs, separate holdout, transparent conditional INR allocations. No total operating cost or realized savings claim
G2 | VERIFIED LOCALLY | Pilot policies, empty unknown actions and management. Existing app had no brand rows, evaluation rows used pilot names and demo brand rows were confined to the synthetic environment
B1 | MISSING | No reliable consented voice path for absent browsers
B2 | PARTIALLY IMPLEMENTED | VERIFIED LIVE SANDBOX for both serviceability outcomes. Corrected address sequence tested with controlled dependencies
B3 | VERIFIED WITH GENUINE LOCAL AI | Native scripts tested. No human native-language sign-off
S1–S9 | PARTIALLY IMPLEMENTED | Local development and private rehearsal material. Public repository, uptime, external evaluation and submission deferred
