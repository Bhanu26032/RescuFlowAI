# Foundation decisions

## Milestone 7

Use a single protected POST boundary to avoid search details in URLs. Reference an NDR by UUID, preserve brand identity, use native HTML meters and CSS bars, poll with bounds, separate operator and customer cookies, and label unknown shipment fields explicitly. Use separate test ports and a new disposable browser tenant so verification cannot spend participant invitations. See [operations](operations.md).

## Milestone 6

Use a capability fragment to omit the token from request paths, rotate it into a short scoped cookie and poll ordered messages with bounded backoff. Reuse existing token, state, budget and ledger tables. Separate the local demonstration by database, process and network binding. See [trade-offs](customer.md).

## Milestone 5

Use a new migration for database-enforced action identity and shared ingress throttling. Permit scoped local address review and restrict time-specific consent to reattempts. Keep conflict evidence uncertain. Enrich the existing shipment trail instead of copying an event stream. Count replies as contact and explicitly separate unknown outcomes. Use an outcome-stratified grouped partition, including all silence in one group. See [operational assumptions](hardening.md).

## Milestone 4

Choose the official SDK and require explicit model selection. Use reviewed four-language copy selected via structured decisions, with no raw model prose or tools. Favor privacy over recognition breadth. Persist encrypted slots and meter model attempts separately. Restrict prepaid proposals to COD_NOT_READY until the live contract supplies eligibility. Accept only standalone explicit consent. The interactive STOP receipt supersedes the prior zero-receipt choice. Retain silent background suppression. Share worker leases with the evaluator and fail closed on ambiguous lookup. See [limits and defaults](agent.md).

## Milestone 3 additions

- Use PostgreSQL and the existing TypeScript compiler for a standalone worker. Default to two loops, six job claims, 180-second leases and explicit polling opt-in. Limit feed reservations to alternate normal slots. Reconsider throughput with live evidence.
- Use committed inbox rows as the publication boundary. Wake waiting generation jobs only with an enabled handler. Retain provisional 45-minute reminder and 30-minute escalation delays. Calculate the deadline from attempted time, falling back to discovery when absent.
- Prefer detected language, then the supplied preference, then English or the first allowed language. Preserve null preference. The ten pilot brands share example defaults. Opening style is an enum to avoid arbitrary instructions.
- No STOP acknowledgement. Serialize by tenant and protected contact. Pause automation on takeover and discard stale proposals. Withdraw accepted but unattempted writes when details change. Require attributable evidence before resolving ambiguous writes. Never count a confirmed booking as delivered.
- Development-only provisioning, eight-hour operator sessions, one-hour default customer access and 24-hour evaluator references are engineering defaults. Store encrypted evaluator material because later requests require Bearer authentication. Keep public routes disabled.

- Use Node 24, Next App Router, React 19, TypeScript 5.9 strict and Tailwind 4. Keep ESLint 9 for current plugin compatibility, review its deprecation before release. Native elements and Lucide suffice for this page. Defer service SDKs.
- Keep application health dynamic and limited to local foundation settings. Fail invalid settings without disclosing values. Parse service settings only when needed.
- Provisional contact-to-reminder interval 45 minutes, then 30 minutes to escalation, with 5-minute polling. Confirm with the desk and model page volume against quota.
- Count delivered rescues separately from initiated actions. Confirm cohort definitions and access to delivery events.
- Milestone 2 supersedes SQL deferral. Use pg and native PostgreSQL 17.12 for isolated tests. Preserve internal UUIDs independently of unverified response fields. Hosting, worker and model remain undecided.

## Milestone 2 assumptions

- Treat HTTP 409 on a shipment change as inconclusive. The official reference does not specify its meaning. Hold the action for reconciliation and block conflicting changes without automatically retrying the 409.

- The [participant-supplied official reference](reference/tms-api-official.md) governs TMS request behavior. Cover the entire 5xx class for normal requests. Keep single-attempt provisioning until tenant creation deduplication is verified. Record environment-specific reachability separately from response evidence.

- Keep one tenant per stable credential hash until the official tenant identifier and key rotation semantics are known. Key replacement currently creates a different binding. Migrate suppression and ledger state before rotating.
- Store only AWB, NDR identifier, reason, contact digest and status for ingestion. Assume immutable AWB contact and closed NDRs stay closed. Reject conflicting identities. Unknown contact blocks messaging. No raw feed archive.
- Use five-minute completion-to-next-poll delay, 90-second page leases, 120-second action leases, 24 reservations/minute, 8-second HTTP attempts and 30-second per-call deadlines. Separate reads and writes each get a deadline. Database timeouts are separate.
- A confirmation UUID comes from trusted authorization upstream. The ledger replaces a second job queue for this milestone. Recheck evidence and key lifetime before manual replay. No general scheduler or automatic uncertain-action loop.
- Address syntax accepts a leading numbered house or unit with common prefixes. Ambiguous local formats need clarification. The six-digit format and TMS serviceability are separate checks.
- Store structured event names and correlation IDs only. No response bodies in timelines. The webhook hint is internal until signed delivery and payload fields are specified.

## 22 December 2026 · Milestone 8

Use the existing grouped partition and production Agent with a separate PostgreSQL role and database. A fixed weekday clock makes relative schedules comparable. Preserve safety rules even when literal pilot replies do not meet confirmation requirements. Treat proposal accuracy and execution as separate criteria. Prefer local CLI authorization, unique run IDs and single-run locking over browser spending controls. Require verified prices and stop on unknown usage. Keep global evaluation summaries in one reporting database bound to one designated tenant. Do not authorize telephony or deployment through an evaluation flag.

## Milestone 8.1 · Explicit consent

Match a complete normalized assent plus at most one endorsement or polite request. Preserve question marks, conditions, unrelated clauses and changed delivery details as reasons to withhold authorization. Keep the existing transactional proposal ID, owner, version, state, policy and ledger checks. Short conversational numeric corrections require a pending pin question. Infer a city from a trailing city and pin only with street or landmark context. Restrict the cash-negation exception to an explicit online payment request. Use first-intent and confirmation diagnostics independently of the strict scorer.

## Milestone 8.1 TMS diagnostics

Use the official HTTPS origin and the runtime's ordinary resolver. Separate public verification from opt-in credentialed reads. Match the existing provisional page validator. Never print raw errors or payloads. Reserve a durable exclusive attempt file before tenant creation and retain it on any outcome. This prevents automatic retries on that filesystem.

## Updated sandbox origin

Use a single trusted origin in server validation and the client. Keep the diagnostic pinned to the same official root. Map the observed data envelope at the transport boundary. Discard free-text history details and separate ordinary history from per-key proof. Retain shared rate limits and explicit synthetic-only approval for future write tests.

## 22 December 2026 · Release separation

Use a single Node 24 image and direct Node entry points for independent signal handling. Move the typed Next configuration to equivalent ESM with JSDoc so startup needs no development compiler. Avoid startup DDL and seed data. Use a separate migration login and reject unknown history. Preserve existing local databases unchanged. A new validation profile blocks TMS transport and AI settings and restricts database targets. Account creation is an insert-only offline job with no public route. A tenant heartbeat complements process supervision. It cannot identify failed replicas individually.

## 22 December 2026 · Audit scope

Keep the original evaluation inputs because both JSONL files match the official update. Preserve the historical benchmark after inspecting failures and use fresh examples for future independent validation. Separate generic readiness from the stricter judging preflight. Require verified PostgreSQL certificates when comparing hosts. Keep expanded pilot materials and participant notes out of Git.

## 9C implementation

Reused customer_tokens, action_ledger and shipment_events to avoid a migration or destructive reset. Serialized access exchange and revocation on the same case. Kept the public evaluator independent. Use explicit pilot authorization at first encounter and escalation for restricted brands. Preserve payment data locally and pass only bounded intent signals. Separate generic health from judging configuration. No terminal TMS interpretation has been invented. Decline to count an intervention as delivery without proof.

## 9D local inference and scoped evidence

Use an original CPU-only sparse classifier behind the common provider boundary. Fit once per process and avoid a customer text cache. The privacy vocabulary sacrifices some recall. Keep commands and confirmation in deterministic code. Use a single atomic usage insert and map driver errors to storage. A POST snapshot must match the requested change. The live repeated synthetic contact demonstrated why consent must remain broader than a shipment. Preserve suppression across cases.

Voice remains unavailable. A genuine outbound browser call requires an active consented browser, private signaling, microphone permission and a reachable media path. A no-reply customer may never have opened the invitation. Direct connectivity cannot be assumed across NAT and no authorized TURN service exists. Avoid exposing SDP, ICE candidates or customer media. See [WebRTC relay guidance](https://webrtc.org/getting-started/turn-server) and [microphone permission requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). No PSTN service, call or TTS substitute was added.
