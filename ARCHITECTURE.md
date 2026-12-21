# Architecture

Only the Next.js foundation, server configuration, health and scheduling policy run today. The following is the target design.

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

Postgres jobs avoid another service but require a worker and lease monitoring. Polling costs quota but repairs webhook loss. Structured extraction helps with mixed language while local rules retain authority. No connection, migration or provider choice yet. Validate lifecycle identifiers, delivery evidence and tenant policies against the sandbox and real Postgres first.
