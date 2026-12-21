# Architecture

The Next.js foundation, health, configuration, scheduling policy and server-side TMS and persistence libraries exist. The diagram includes planned components. No worker or user-facing integration is running.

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

Migration 001 implements eight tables under rescue. See [setup](docs/database.md). Shipment and NDR UUIDs are independent of external keys. Timeline rows use bigint identity as an ordering tie-breaker and unique event keys per shipment. Checkpoints and suppression use composite primary keys. The ledger itself is the durable action queue. Poll checkpoints are the recurring job state. A separate general scheduler, conversation job table and reserved STOP capacity remain planned.

src/lib/db/store.ts binds a tenant to one credential fingerprint and scopes parameterized queries. Cross-tenant shipment references are blocked by composite foreign keys. The private schema is for a trusted backend only. Application roles, row-level policies and key rotation have not been deployed. Contact HMACs normalize to the last ten digits. Unknown contacts suppress outreach by default. STOP is stored before HTTP, with a shipment fallback when contact is absent. A later sync can propagate that suppression to the contact. The desk must still handle unmatched identities.

src/lib/tms/actions.ts takes a durable confirmation UUID, validates a discriminated action, locks the shipment and commits a unique ledger record and request event. The ordered Zod output is encrypted with AES-256-GCM using a tenant-derived key, random nonce and confirmation as associated data. The AWB and normalized payload are bound with a keyed digest. Reference values are digested. An independent random TMS UUID persists across retries. A conflicting payload or a second unresolved non-STOP action is rejected. Repeated submissions return the existing state. A fresh confirmation may follow a completed decision.

PENDING transitions atomically to IN_PROGRESS with a 120-second lease. Attempt events commit before HTTP. No transaction spans the remote call. Result and event commit together under the lease token. FAILED records definitive failures. UNCERTAIN records ambiguous outcomes for pending() review. Explicit resume checks for matching AWB, action, key and positive timeline evidence before replaying the original protected request. Unattributed status alone cannot prove success. These remote semantics remain provisional.

SharedBudget serializes per-fingerprint reservations using a PostgreSQL row lock and database time. A 429 advances the shared next-available timestamp. Every HTTP attempt reserves capacity. Pollers claim a 90-second per-status lease, fetch outside transactions and commit each page with its next checkpoint under the lease token. The final page resets to page one with a configured delay. If a caller fails, another invocation can recover after expiry. Terminal closed status takes precedence over stale open pages.
