# Foundation decisions

## Scoped judge interaction

Authorized official tests use the same brand policy, action validation and operation services as the workstation. A private invitation can use a fresh, organizer-approved sandbox AWB when the generator reuses a stopped contact. An official action receipt contributes to the corresponding Ops action counts. The source shipment's archived delivery evidence stays tied to its original action.

Use the existing Lambda for authorized official sandbox reattempts. The private invocation creates a sandbox NDR and enforces STOP before issuing a customer invitation. Persist the transport identity with the scoped NDR so Shipments and analytics can distinguish official receipts from simulations. Keep downstream outcome proof separate.

Apply scoped progress to the selected source record in the existing Ops cohort query so row filters, attention flags and aggregate KPIs agree. Keep downstream evidence and historical timing inputs independent of judge activity. Label simulated resolutions in Shipments and Analytics.

Open the shipment's existing customer workflow directly from Ops. Store each judge's operational changes in a session tenant within the hosted operational database, linked to the selected source shipment. Row-level security enforces the tenant boundary. The originating browser's customer session supplies the case and activity displayed in Ops. The pilot and evaluation cohorts use their original records for reporting.

Use the existing Lambda, API Gateway, Amplify Basic site, worker, and RDS instance. Restore the approved sandbox history from an allowlist of operational fields and keep the six recorded checks separate from the pilot cohort. The previous cloud seed is retained privately for rollback. Give public chat a separate logical database and writer login. Use the customer session to authorize both conversation reads and scoped demo operator actions. The chat transport accepts only newly allocated judge shipment references, and simulation receipts stay labeled as such.

## Amplify database migration

Preserve the two PostgreSQL databases and separate the public synthetic demo and reporting projection from the private archive. The Amplify-managed database relay signs in as its database owner. A direct deployment using that connector would change the current role separation and the two-database connection contract. Private Amazon RDS PostgreSQL preserves those boundaries and uses a VPC connector for the hosted web application.

The AWS Free Tier API reports an active Free plan ending June 22, 2027. Use the participant's USD 100 limit for this project. The Mumbai rates support a 730-hour estimate of USD 70.93 for a Single-AZ `db.t4g.micro`, 20 GiB gp3, one NAT gateway and public IPv4 address, one ARM Fargate worker at 0.25 vCPU and 0.5 GiB, and modest log, secret, image and network usage. `db.t3.micro` increases the estimate to USD 74.58. The estimate excludes tax, excess backups, and usage beyond the stated assumptions. Gross-cost budget alerts were configured before starting the resources.

Amplify rejected attaching the active connector to production because the account uses Amplify Basic. The documented Amplify Pro requirement adds USD 20 per month at list price. Keep RDS private and retain the existing production deployment while resolving the hosting choice. [Amplify plan feature matrix](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

The Basic-compatible release uses API Gateway and a Node.js Lambda in the RDS VPC. The two endpoints invoke the existing reporting and readiness logic with a dedicated PostgreSQL reader. Amplify keeps the browser-facing same-origin API and holds the transport credential only. This preserves the separate RDS reporting database, the running worker and the existing native and Docker paths.

Publish one-to-one anonymized pilot rows from the pinned original JSONL. Verify the six sandbox cases remain outside the public projection. Source shipment and event identifiers were rekeyed in the workstation import, so matching grouped totals does not establish a row-level crosswalk for historical outcomes. Preserve the existing evaluation summaries and private archives. Opt the public deployment into a separate database reader that cannot issue operator commands or open transcripts. Run the worker with its own login and the simulated TMS transport.

## Production Compose

Use the same image for separate supervised web and worker services and one-off jobs. Keep production PostgreSQL managed independently of the Compose lifecycle so stopping or replacing the app containers preserves state. Retain isolated local Compose for validation.

## Evaluation history access

Use a SELECT-only aggregate view for local reporting in `rf_eval`, via the existing application role and loopback sandbox scope. Keep the evaluator writer and conversation tables isolated. Managed reporting keeps the existing tenant binding and administrator authorization.

## Final release cohort

Use journaled external event IDs to distinguish validation history, with a tenant-key match before local development loads private journals. Keep the hosted override in server-side configuration. Distinguish event counts from shipment counts and report the resolution sample size alongside elapsed time. Let existing Ops reads finish before issuing replacements, with the existing timeout as a bound.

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
## Evaluation readiness follow-up

The benchmark's Git trust override applies only to its own checkout and two read-only metadata calls. It does not configure Git globally. Browser fixtures override application flags in their own subprocesses. PostgreSQL supplies the heartbeat timestamp and the observation clock so web-host skew cannot misclassify a current heartbeat.

Provenance audit categories are evidence labels only. Matching an AWB, reason and exact attempt time once on both sides is stronger than matching the AWB alone. Neither changes the event ID or database cohort. Transcript masking normalizes known terms consistently with the displayed text and escapes them before constructing a regex.

The scoped prepaid receipt and a later observed pending mode can establish awaiting payment. The ledger never infers collection from a mode switch, link, or ordinary timeline entry. TMS owns the payment channel and the app discards its raw link.

A no-reply escalation represents a missed response rather than operator ownership. A subsequent customer reply can resume it only under the existing conversation lock, while a real takeover or review for another reason keeps its existing protections. The customer snapshot applies reason and brand policy before exposing structured controls.

Hosted operations trust an existing gateway to authenticate a provisioned operator. The web server validates a server-to-server proof on every request and reuses the tenant's stored role. The runtime does not provision accounts from headers. The customer and evaluator paths keep their existing scoped authorization. The desk sends masked transcript text and audits reads. Exact hour preferences become a broad slot proposal with a localized explanation and explicit confirmation.

The local sandbox can mint a scoped customer chat invitation for an automation-owned conversation after initial publication. This uses the existing tenant, state, STOP, and evaluator guards. It neither assigns the conversation nor revokes other chat sessions. Manually rotating links remains a separate action. The Ops cohort uses a participant-provided list of recorded synthetic NDR IDs for the selected sandbox and keeps every event searchable.

The later login-free sandbox path uses a normal operator role with a random one-hour database session kept on the server. Its reserved identity is tenant-scoped and cannot sign in through the staff login command. The route requires an explicit flag, the loopback Next.js development origin and the local rf_app database. Managed runtime rejects the flag. Brand editing remains administrator-only.

The root renders the Ops Console. Operator sign-in sits inside the console because shipment content and takeover commands require a tenant-bound session. Both capability-based customer access and evaluator access continue through their own server boundaries. The local operator CLI uses an explicit local mode against a loopback app and database. Managed provisioning continues to require managed schema checks.

Average resolution time uses the arithmetic mean of the same per-shipment intervals as the pilot median. Physical outcomes still depend on verified downstream evidence. The TMS status filter uses the stored feed status independently of conversation state.
## Use one workstation database across launch methods

Keep `rf_app` and the read-only reporting view in `rf_eval` on the existing Windows PostgreSQL listener. Docker Desktop translates only the host through `host.docker.internal`. Use the existing sandbox permission checks for login-free local access, bind web to loopback, and use a PostgreSQL session lock to prevent two workers from processing the local queue. Existing validation and hosted deployments retain their separate security and storage roles. Fresh installations can seed known synthetic scenarios in the same application schema without importing participant data.

The workstation audit outputs a tenant-bound pilot import cutoff and exact sandbox check IDs into an ignored env file shared by both web start commands. Match the original brand, reason, and language distribution before approving the cutoff. Use the existing `discovered_at` timestamp to exclude subsequent imports from pilot metrics and keep the existing check selection in Shipments and Inbox. A rekeyed event has no individual source match merely because its cohort distribution matches.
# Submission parity repair

Keep Amplify as the submission host. Its existing PostgreSQL bridge and worker passed readiness. The previous official pilot cutover also closed the judge chat path. Restore that path on the original shipment screen, with scoped sessions and simulated shipment execution. Keep official actions under the existing private authorization and keep shared shipment history read-only for judges. Extend idle hosted refresh intervals while retaining immediate refresh on navigation and focus.
