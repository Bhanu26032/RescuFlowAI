# Architecture

The Next.js foundation, TMS libraries, PostgreSQL conversations and standalone worker exist. The agent and evaluator are now local server components. Customer chat and the operations console run locally. Nothing is deployed.

## Milestone 7

The staff shell calls the same-origin POST /api/ops boundary. Accounts and Conversations own authentication and mutations. Server-side PostgreSQL queries join authorized NDRs and conversation records with ledger and downstream evidence. A staff cookie is independent of the customer capability. Migration 005 adds audit storage, query indexes and a feed completion timestamp. See [operations](docs/operations.md).

## Milestone 6

The public Next landing page and static chat shell contain no shipment records. The client exchanges an invitation with /api/customer, reads scoped snapshots and posts versioned turns. The server passes requests to the same Agent and Conversations services as evaluation. Browser state is disposable. PostgreSQL owns message order, suppression, current proposals and outcomes. [Customer architecture and limitations](docs/customer.md) cover the local transport harness and trust boundaries.

## Milestone 5

The evaluator reads a bounded UTF-8 stream, checks the caller budget in PostgreSQL and reuses the existing Agent and worker queue. Operations authenticates the session inside each read transaction, joins shipment events with conversation state and aggregates usage and outcomes separately. Migration 004 protects ledger identity and adds shared ingress limits. See [semantics and trade-offs](docs/hardening.md).

## Milestone 4

Agent.respond accepts authenticated turns. The local privacy gateway projects a bounded delivery vocabulary and field references into a structured OpenAI request. Model decisions inform a typed planner. Encrypted details and any proposal commit with the rendered message under the version and contact locks. STOP and narrow affirmative commands run directly in the inbound transaction. The HTTP path claims the same durable jobs as the worker. Migration 003 adds encrypted memory and per-attempt usage. See [agent design](docs/agent.md).

## Milestone 3 implementation

Migration 002 extends 001 in place. The 18 tables include the eight listed in [Milestone 2 acceptance](docs/milestone-2-acceptance.md) plus brands, conversations, messages, conversation_events, confirmations, scheduled_jobs, operators, operator_sessions, customer_tokens and evaluator_credentials. NDR metadata supplies brand, language and time. Each conversation snapshots the brand association and reason. Operator sessions, customer tokens and evaluator references use digest primary keys. The proposed model below remains a longer-term design.

```mermaid
flowchart LR
 Feed[Poll page or trusted webhook lookup] --> N[NDR upsert]
 N -->|same transaction| Q[(Postgres jobs)]
 Q --> W[Standalone Node worker]
 W --> Init[One conversation per NDR]
 Init --> Q
 W --> Gate[Publication checks]
 Gate -->|no provider| Wait[Waiting]
 Gate -->|authorized| Inbox[(Encrypted inbox)]
 Inbox --> Q
 Customer[Scoped inbound service] --> Lock[Contact and conversation locks]
 Desk[Operator session] --> Lock
 Lock --> Inbox
 Lock -->|accept or STOP| L[(Ledger and job)]
 L --> W
 W -->|recheck authorization| X[Action executor]
 X --> T[TMS]
```

The worker shares PostgreSQL coordination across processes. Per-contact advisory locks serialize publication and suppression. Row versions reject stale decisions. The committed inbox defines publication. Providers must generate content without sending externally. The transaction records the next timer. The ledger and queue have separate leases because a worker failure cannot prove whether a remote write succeeded. One-page poll jobs and a secondary feed cooldown leave quota for higher-priority actions. See [conversation lifecycle](docs/conversations.md) and [worker operations](docs/worker.md).

```mermaid
flowchart LR
 T[TMS] -->|poll and webhook| I[Ingestion]
 I --> D[(PostgreSQL)]
 D --> W[Job worker]
 W --> A[Conversation engine]
 C[Web chat and evaluator] <--> A
 A <--> M[Redaction and structured AI adapter]
 A --> P[Policy and confirmation]
 P --> E[Controlled executor]
 E -->|persistent key| T
 E --> D
 A --> D
 D --> O[Operations console]
 O -->|takeover| A
```

Keep one codebase. App Router handles HTTP and components present views. Under src/lib, config owns server settings, tms owns fixed-host transport and ingestion, agent owns state transitions and executor, policies and brands constrain actions, ai parses structured output, security handles access and masking, db and jobs own persistence and leases, analytics computes cohorts. Shared domain types belong in src/types. Keep DB migrations in supabase/migrations when verified. Use tests/unit, tests/integration and tests/e2e.

## Proposed relational model

UUID id primary key on every table. Except tenants, require tenant_id FK to tenants and unique (tenant_id,id). Every reference below uses that composite FK to exclude cross-tenant joins. U and I mean unique and indexed respectively, prefixed with tenant_id unless specified.

| Table | Fields and references | Constraints and indexes |
|---|---|---|
| tenants | external_ref, encrypted credential, key version, expiry | globally unique external_ref |
| brands | name, language and action policy | U name |
| shipments | brand→brands, awb, contact digest, encrypted details, delivery state | U awb, I contact digest |
| ndrs | shipment→shipments, external_id, reason, attempted_at, status | U external_id, I status + attempted_at |
| operators | auth subject, role | U subject |
| conversations | ndr→ndrs, owner→operators nullable, state, revision | U ndr, I state + owner |
| messages | conversation→conversations, source_id, sequence, encrypted body, sender | U conversation + source_id, U conversation + sequence |
| shipment_events | shipment→shipments, event_key, type, at, redacted detail | U event_key, I shipment + at |
| action_ledger | conversation→conversations, logical_action, persistent key, encrypted request, digest, status | U conversation + logical_action, U key, I status |
| scheduled_jobs | conversation→conversations nullable, dedupe_key, due, lease_until, lease_token, attempts | U dedupe_key, global partial I due for ready jobs, I lease_until |
| opt_outs | contact digest, timestamp, sync state | U contact digest |
| ai_usage | conversation→conversations, call_id, model, tokens, INR, at | U call_id, I at |
| evaluation_runs | dataset version, configuration digest, started_at | I started_at |
| evaluation_results | run→evaluation_runs, conversation→conversations, sample_id, expected and actual labels, INR | U run + sample_id, I run + actual |

## Consistency and protection

Derive tenant from authenticated membership. Enforce row-level policies and tenant predicates in workers. Use isolated short-lived evaluator tenants. Encrypt credentials and sensitive fields with authenticated envelope encryption, unique nonces and versioned keys outside PostgreSQL. Use keyed contact digests for suppression. Keep raw content out of traces, replace identities and addresses locally with opaque references before inference and restore only in validated server logic. Reject uncertain redactions. Never grant AI network or database tools.

Serialize inbound messages and takeover with a conversation row lock. Deduplicate source IDs, increment revision and append timeline events in the same transaction. Run inference outside locks. Recheck revision, ownership, STOP and confirmation before enqueue and again at dispatch. Serialize final dispatch and takeover per conversation. Cancel queued automatic work on takeover or suppression. An in-flight remote action must be reconciled and shown to the operator.

Commit the immutable action and job together before HTTP. Claim due jobs atomically using SELECT FOR UPDATE SKIP LOCKED and UPDATE RETURNING in one short transaction. Fence completion by lease token and recover expired leases. Use one reminder key per conversation. Share the 30/minute budget per credential across polling and writes, reserve capacity for opt-outs, respect Retry-After and back off exponentially with jitter on transient failures. Reuse the stored key and payload after timeout or crash. Reconcile unknown status before any conflicting action, escalate exhausted retries and never claim success from an ambiguous response.

Postgres jobs avoid another service but require a worker and lease monitoring. Polling costs quota but repairs webhook loss. Structured extraction helps with mixed language while local rules retain authority.

## Implemented Milestone 2 subset

Migration 001 implements eight tables under rescue. See [setup](docs/database.md). Shipment and NDR UUIDs are independent of external keys. Timeline rows use bigint identity as an ordering tie-breaker and unique event keys per shipment. Checkpoints and suppression use composite primary keys. Migration 002 adds the durable queue and prioritizes opt-outs.

src/lib/db/store.ts binds a tenant to one credential fingerprint and scopes parameterized queries. Cross-tenant shipment references are blocked by composite foreign keys. The private schema is for a trusted backend only. Application roles, row-level policies and key rotation have not been deployed. Contact HMACs normalize to the last ten digits. Unknown contacts suppress outreach by default. STOP is stored before HTTP, with a shipment fallback when contact is absent. A later sync can propagate that suppression to the contact. The desk must still handle unmatched identities.

src/lib/tms/actions.ts takes a durable confirmation UUID, validates a discriminated action, locks the shipment and commits a unique ledger record and request event. The ordered Zod output is encrypted with AES-256-GCM using a tenant-derived key, random nonce and confirmation as associated data. The AWB and normalized payload are bound with a keyed digest. Reference values are digested. An independent random TMS UUID persists across retries. A conflicting payload or a second unresolved non-STOP action is rejected. Repeated submissions return the existing state. A fresh confirmation may follow a completed decision.

PENDING transitions atomically to IN_PROGRESS with a 120-second lease. Attempt events commit before HTTP. No transaction spans the remote call. Result and event commit together under the lease token. FAILED records definitive failures. UNCERTAIN records ambiguous outcomes for pending() review. Explicit resume checks for matching AWB, action, key and positive timeline evidence before replaying the original protected request. Unattributed status alone cannot prove success. These remote semantics remain provisional.

SharedBudget serializes per-fingerprint reservations using a PostgreSQL row lock and database time. A 429 advances the shared next-available timestamp. Every HTTP attempt reserves capacity. Pollers claim a 90-second per-status lease, fetch outside transactions and commit each page with its next checkpoint under the lease token. The final page resets to page one with a configured delay. If a caller fails, another invocation can recover after expiry. Terminal closed status takes precedence over stale open pages.

## Milestone 8 evaluation boundary

The local CLI validates and partitions private input. Only context enters the existing Agent through scripts/replay.mjs. The isolated rf_eval database stores encrypted conversation history, proposals, durable actions and jobs. The provider can be a limited local decision fixture or the existing OpenAI adapter behind a per-attempt spending check. A distinct synthetic transport is used unless the five-case live suite receives explicit approval. Gold enters scripts/score.mjs after the run of each case. The runner writes evaluation_runs and private JSON/CSV. The dashboard reads aggregate summaries through the administrator API and cannot start work. Migration 006 also stores tenant-specific worker_heartbeats for the health view. See [evaluation methodology](docs/evaluation-methodology.md).

## Managed process boundary · 9A

HTTPS proxy → Next.js web replicas → private PostgreSQL ← persistent Node workers. Web handlers can perform evaluator work directly. Both processes share the same provider, policy, PostgreSQL locks, rate budgets and action ledger. Services use one pool each and can restart independently. An optional second read-only pool serves scoped reports. A separate owner job applies SQL under an advisory lock. Health probes do no provider work. The [runbook](docs/deployment.md) explains startup order and limits. This design needs a continuously supervised process and a database connection budget. It preserves job state across restarts without relying on a web request or local filesystem.

## 9C · access, evidence and measurement

Store.save → durable initialize job → records.initialize → generate. New customer invitations and their timeline events commit together. A random event nonce and a tenant-specific secret derive an opaque capability. Only a digest is used to authenticate it. An authorized desk command can reconstruct an unspent invitation. Exchange takes the conversation lock before rotating to a scoped session. Replacing or revoking access also invalidates active sessions. Evaluator initialization skips invitation generation and keeps its own encrypted credential flow.

An existing open-feed job runs at most one eligible follow-up read. The ledger supplies durable candidates. Shipment events record claim time, backoff, errors and terminal evidence. No additional schema or all-shipment scan job is needed. The default decoder classifies no physical outcomes until genuine TMS semantics are known. SQL counts customer replies as successful contact. Cost estimates require explicitly entered assumptions and verified denominators.

## 9D inference boundary

Filtered words and structured references → process-local TF-IDF classifier → validated decision → deterministic plan → versioned proposal → explicit consent → durable job → scoped TMS receipt. The model and IDF statistics are rebuilt from original examples. Neither the demo transport nor the controlled classifier is imported into the production engine. The [model guide](docs/agent.md) and [sandbox evidence](docs/tms-contract.md) describe limits. A scheduled worker can drain a bounded batch with npm run worker:once. No web-accessible scheduler is provided.
