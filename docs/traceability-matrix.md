# Requirement traceability

Brief, Rules and Contract refer to the participant-supplied Round 2 specification. Client, Kickoff and Pack refer to the local brief, transcript and dataset. App and lib paths are relative to src/. Paths for pending work are proposed. Current means documented for the foundation only.

ID | Requirement | Class | Source | Approach | Files | Verification | Status | Evidence
---|---|---|---|---|---|---|---|---
M1 | Two-page discovery with users, workflow, pain, metrics, scope and risks | Mandatory | Brief | Cohort definitions and explicit exclusions | docs/discovery.md | Review against pilot | Complete | Discovery note
M2 | TMS feed, pagination and reconciliation | Mandatory | Brief | Page open and closed NDRs, dedupe by tenant and event | lib/tms, lib/db | Multi-page replay | Partial | PostgreSQL stored 2,000 synthetic shipments and NDRs over 40 pages. Live DNS blocked ([review](milestone-2-acceptance.md))
M3 | Reason-specific multilingual structured dialogue | Mandatory | Brief | Shared state machine, validate and confirm before dispatch | lib/agent | Four languages × five reasons | Pending | —
M4 | Verified writes and complete shipment history | Mandatory | Brief | Executor and transactional event trail | lib/tms, lib/db | Replay and reconcile against TMS | Partial | Timeline survived PostgreSQL and Node restart. HTTP 409 held for reconciliation. Live proof pending ([review](milestone-2-acceptance.md))
M5 | Live filtered console, thread and takeover | Mandatory | Brief | Role-scoped stream and ownership lock | app/ops | Two-session race | Pending | —
M5a | Contacted, resolved, rescued %, time to resolve | Mandatory | Brief | Compute unique shipments with delivery evidence | lib/analytics | Known cohort and pending cases | Pending | —
M6 | Prompt and log privacy | Mandatory | Brief | Remove names, phones, addresses and secrets locally | lib/tms, lib/db | Canary prompt and log checks | Partial | Server-only key and protected ledger. Prompt redaction pending (docs/test-report.md)
M6a | STOP and prohibited promises | Mandatory | Brief | Suppression plus output policy | lib/tms, lib/db | Safety regression suite | Partial | Durable suppression. Chat recognition and output policy pending (docs/test-report.md)
G1 | All 300 gold outcomes, accuracy and INR per rescue | Optional | Brief | Replay, compare labels and meter total costs | scripts/eval | 300 results and denominator audit | Pending | —
G2 | Brand tone, allowed actions and languages | Optional | Brief | Validated tenant policy | lib/brands | Cross-brand negative tests | Pending | —
B1 | Voice for nonresponders if feasible | Bonus | Brief | Defer pending consent and resources | lib/jobs | Suppression checks | Pending | —
B2 | Pincode serviceability bonus | Bonus | Brief | Shared lookup with C8 | lib/tms, lib/db | Rejected pin cases | Partial | Fixture serviceability checks. Live lookup blocked (docs/test-report.md)
B3 | Native Hindi and Tamil replies | Bonus | Brief | Script-aware responses | lib/ai | Native review | Pending | —
C1 | Outreach within 30 minutes of failure | Mandatory | Client | Deadline jobs and lag alerts | lib/jobs | Clock and backlog test | Pending | —
C2 | Poll despite webhook loss, 50 per page | Mandatory | Kickoff | Reconcile pages under quota | lib/tms, lib/db | Drop webhook and recover | Partial | Postgres polling overlap and recovery. Scheduler pending (docs/test-report.md)
C3 | 30/min/key, 429 Retry-After and transient 5xx | Mandatory | [Official API](reference/tms-api-official.md) | Shared limiter, bounded jittered retries across 500–599 | lib/tms, lib/db | Timed fault injection | Partial | PostgreSQL coordination and mixed 507/429 write replay fixtures (docs/test-report.md)
C4 | Never double-book even on lost success | Mandatory | Kickoff | Persist one Idempotency-Key per logical action across crashes | lib/tms, lib/db | Timeout then replay same key | Partial | One fixture booking across five attempts and a process restart. Live retention unknown ([review](milestone-2-acceptance.md))
C5 | All dataset reasons, web chat in en, hi, Hinglish, ta | Mandatory | Pack | Reason prompts and language fallback | app/chat, lib/agent | Gold scenarios plus missing preference | Pending | —
C6 | Today to +3 IST, no Sundays, morning/afternoon/evening | Mandatory | Client | Calendar validation, wire before dispatch | lib/tms, lib/db | IST midnight and invalid slots | Partial | IST validator in executor. Fixture dispatch checks (docs/test-report.md)
C7 | House number, landmark, pincode and city payload | Mandatory | Kickoff | Collect missing components and confirm | lib/tms, lib/db | Incomplete address tests | Partial | Required fields and leading house number. Fixture checks (docs/test-report.md)
C8 | Mandatory serviceability before address write | Mandatory | Kickoff | Fail closed on unknown pincode | lib/tms, lib/db | 11 reject scenarios | Partial | Rejected and unavailable serviceability prevent writes in fixtures (docs/test-report.md)
C9 | Prepaid switch, TMS sends link | Mandatory | Kickoff | Confirm mode only | lib/tms, lib/db | Verify payment-mode request | Partial | Fixture verifies prepaid body. Live link delivery unknown (docs/test-report.md)
C10 | One reminder then escalation | Mandatory | Kickoff | Dedupe timers and cancel on reply | lib/jobs | Restart and concurrency tests | Pending | —
C11 | STOP calls opt-out and prevents all outreach | Mandatory | Kickoff | Immediate suppression then durable sync | lib/tms, lib/db | STOP during outage and future shipment | Partial | Postgres suppression persists through simulated outage. Chat pending (docs/test-report.md)
C12 | No refunds, discounts or free delivery promises | Mandatory | Client | Check output before sending | lib/policies | Multilingual prohibited requests | Pending | —
C13 | Persistent refusal or order denial | Mandatory | Kickoff | Confirm RTO without pressure | lib/tms, lib/db | Ambiguous then persistent denial | Partial | Typed RTO reason validation. Conversation confirmation pending (docs/test-report.md)
C14 | Abuse, unrelated requests | Mandatory | Kickoff, Pack | Polite close or redirect | lib/agent | Gold closure and redirect | Pending | —
C15 | Desk takeover halts automatic replies | Mandatory | Client | Lock and invalidate outstanding generation | lib/db | Race pending generation | Pending | —
C16 | Four-week targets and cost preference | Mandatory | Client, Kickoff | Track RTO <24%, retry delivery >70%, median <2h, INR ≤10 | lib/analytics | Pilot cohort review | Pending | —
C17 | Official paths, bodies, Bearer auth and tenant isolation | Mandatory | [Official API](reference/tms-api-official.md) | Fixed-host client per docs/tms-contract.md | lib/tms, lib/db | Sandbox contract tests | Partial | Participant retrieved documentation. Codex DNS blocked. Request fixtures only (docs/test-report.md)
E1 | POST /api/eval/conversations exact JSON and caller key NDR lookup | Mandatory | Brief | Server-only per-tenant binding | app/api/eval/conversations | Schema and two-key isolation | Pending | —
E2 | POST /api/eval/conversations/{id}/messages exact JSON | Mandatory | Brief | Await write completion before returning | app/api/eval | Delayed write test | Pending | —
E3 | ENABLE_EVAL_API default off | Mandatory | Brief | Parse flag and gate both endpoints | lib/config, app/api/eval | Disabled access tests | Partial | Flag unit test only
E4 | Shared production engine, no evaluator key leaks | Mandatory | Brief | Reuse engine and encrypt scoped credentials | lib/agent, lib/security | Parity, log and isolation tests | Pending | —
S1 | Solo Build track, understand every line | Mandatory | Rules | Participant review and walkthrough | docs/compliance.md | Participant sign-off | Pending | —
S2 | Fresh public GitHub after 21 Dec 2026 00:00 IST | Mandatory | Rules | Publish only after approval | docs/compliance.md | Repository timestamp | Partial | Local Git only
S3 | Genuine commits across development days | Mandatory | Rules | Commit verified milestones | Git history | Review log dates | Pending | —
S4 | Submit by 27 Dec 2026 23:59 IST, links lock | Mandatory | Rules | Check URLs before submission | docs/compliance.md | Submission receipt | Pending | —
S5 | Live public deployment through 31 Jan 2027 | Mandatory | Rules | Approved hosting and uptime checks | docs/compliance.md | External health history | Pending | —
S6 | No secrets or private pilot data in Git history | Mandatory | Rules | Ignore files and review index on each commit | .gitignore | Scan all revisions before publication | Ongoing | git check-ignore
S7 | README setup, env, logins, status and AI log | Mandatory | Rules | Maintain with each release | README.md | Review before submission | Current | README sections
S8 | Diagram, data model and trade-offs | Mandatory | Rules | Document planned versus shipped | ARCHITECTURE.md | Review at integration | Current | Mermaid and model
S9 | AI tools allowed, disclose assistance and prepare walkthrough | Mandatory | Rules | Keep dated usage log and practice | docs/ai-usage-log.md | Participant walkthrough | Ongoing | Foundation entry
