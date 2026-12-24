# RescueFlow AI architecture

## System overview

RescueFlow AI polls Dellivery’s official TMS for non-delivery reports, creates a scoped web conversation, and converts a confirmed customer decision into a durable TMS action. The customer uses a WhatsApp-style web chat. Operations staff use a separate authorized console for timelines, metrics and takeover. PostgreSQL is the source of truth for conversation state, actions and recorded outcomes.

```mermaid
flowchart LR
  subgraph External
    TMS["Official Dellivery TMS"]
  end
  subgraph Browser["Customer, evaluator and staff boundaries"]
    Chat["Customer web chat"]
    Judge["Evaluator with supplied TMS key"]
    Ops["Ops Console and trusted staff gateway"]
  end
  subgraph Private["Trusted application runtime"]
    Customer["Customer API and scoped invitation"]
    Eval["Two flag-gated evaluator POST routes"]
    Desk["Authorized Ops API"]
    Agent["Agent orchestrator"]
    AI["Local intent classifier and entity extraction"]
    Policy["Brand policy, validation and confirmation"]
    Worker["Persistent worker and NDR polling"]
    Client["TMS client and shared rate budget"]
    Executor["Action execution and reconciliation"]
    DB[("Private PostgreSQL: NDRs, jobs, ledger and timeline")]
  end
  subgraph Replay["Isolated evaluation"]
    Harness["300-case CLI and outcome scoring"]
    EvalAgent["Shared agent code and simulated TMS"]
    EvalDB[("rf_eval: cases and runs")]
    Reports["Aggregate report projection"]
  end
  Chat <-->|"Scoped turns and responses"| Customer
  Judge <-->|"Request and scoped response"| Eval
  Ops <-->|"Filters, timeline and takeover"| Desk
  Customer <--> Agent
  Eval <--> Agent
  Eval -->|"Read with evaluator key"| Client
  Agent <--> AI
  Agent <--> Policy
  Agent <-->|"Turns, proposals and confirmation"| DB
  Desk <-->|"Reports and authorized changes"| DB
  Worker <-->|"Claim jobs and persist NDR pages"| DB
  Worker -->|"Fetch open and closed NDR pages"| Client
  Agent -->|"Complete matching API job"| Executor
  Worker --> Executor
  Executor <-->|"Lease, receipt and timeline"| DB
  Executor <-->|"Write or reconcile using persistent key"| Client
  Client <-->|"Authenticated HTTPS reads and writes"| TMS
  Harness --> EvalAgent
  EvalAgent <--> EvalDB
  EvalDB --> Reports
  Reports -->|"Read-only and workspace scoped"| Desk
```

## Component responsibilities

| Component | Source and responsibility |
|---|---|
| Web and HTTP | [Customer UI](src/app/chat/page.tsx), [customer HTTP](src/lib/customer/http.ts), [Ops UI](src/app/ops/console.tsx) and [Ops HTTP](src/lib/ops/http.ts). Handle scoped customer turns and authorized staff reporting. |
| Agent and policy | [Agent](src/lib/ai/agent.ts), [gateway](src/lib/security/gateway.ts), [local model](src/lib/ai/local.ts) and [policy](src/lib/conversations/policy.ts). Extract privacy-filtered intent and entities, validate brand actions and produce a proposal. |
| State and access | [Conversation service](src/lib/conversations/service.ts), [access](src/lib/conversations/access.ts), [invitations](src/lib/conversations/invitations.ts) and [store](src/lib/db/store.ts). Own session scope, encrypted messages, tenant binding, versioned transitions and persistence. |
| TMS integration | [Transport](src/lib/tms/client.ts), [ledger executor](src/lib/tms/actions.ts) and [outcome observation](src/lib/jobs/outcomes.ts). Own official API requests, receipts, retries and reconciliation. |
| Background work | [Worker](src/lib/jobs/worker.ts), [queue](src/lib/jobs/queue.ts) and [handlers](src/lib/jobs/handlers.ts). Schedule feed pages, outreach, one reminder, escalation and action processing. |
| Reporting | [Ops SQL](src/lib/ops/queries.ts), [evaluation history](src/app/ops/evaluation.tsx) and [transcript masking](src/lib/ops/transcript.ts). Project actual outcomes, costs and masked records. |
| Evaluation | [Evaluator routes](src/app/api/eval/conversations), [benchmark](scripts/benchmark.mjs), [replay](scripts/replay.mjs) and [scorer](scripts/score.mjs). Separate judge requests from isolated benchmark cases. |

## Data model

The six [SQL migrations](supabase/migrations) define the `rescue` schema. The diagram shows the principal foreign keys. Evaluator run summaries in `evaluation_runs` have no foreign key to individual conversations. The app binds the ledger’s confirmation UUID and digest to the accepted proposal in its transaction. The schema also applies a tenant-scoped foreign key from ledger rows to the corresponding conversation.

```mermaid
erDiagram
  TENANTS ||--o{ SHIPMENTS : scopes
  TENANTS ||--o{ BRANDS : configures
  TENANTS ||--o{ SCHEDULED_JOBS : scopes
  TENANTS ||--o{ OPT_OUTS : suppresses
  SHIPMENTS ||--o{ NDRS : reports
  SHIPMENTS ||--o{ SHIPMENT_EVENTS : records
  SHIPMENTS ||--o{ ACTION_LEDGER : receives
  NDRS ||--o| CONVERSATIONS : starts
  BRANDS ||--o{ CONVERSATIONS : governs
  CONVERSATIONS ||--o{ MESSAGES : contains
  CONVERSATIONS ||--o{ CONVERSATION_EVENTS : records
  CONVERSATIONS ||--o{ CONFIRMATIONS : proposes
  CONVERSATIONS ||--o{ SCHEDULED_JOBS : queues
```

| Tables | Purpose |
|---|---|
| `tenants`, `shipments`, `ndrs` | Credential-fingerprint binding, tenant-local AWBs, and deduplicated external NDR IDs. |
| `brands`, `conversations`, `messages`, `conversation_events` | Brand policies and scoped, versioned conversation history. |
| `confirmations`, `action_ledger`, `shipment_events` | Proposed and accepted actions, the stable TMS idempotency UUID, and the shipment audit timeline. |
| `scheduled_jobs`, `rate_limits`, `sync_checkpoints`, `worker_heartbeats` | Durable work, per-credential quotas, feed cursors and worker liveness. |
| `opt_outs`, `operators`, `operator_sessions`, `customer_tokens`, `evaluator_credentials`, `desk_audit` | Suppression, scoped access and disclosure records. |
| `ai_usage`, `evaluation_runs` | Recorded provider usage and benchmark run summaries. Local Ops reads aggregate history through `rf_eval`’s `evaluation_history` view. |

## End-to-end workflow

1. The worker claims a feed page, reads the official TMS and commits NDR upserts with the next checkpoint.
2. An eligible NDR opens a conversation. Outreach publishes the initial message to the private chat. A silent eligible conversation receives one reminder, followed by escalation.
3. Free text and contextual controls use the same agent. The local pipeline combines classification with IST date and slot extraction, address and pincode parsing, and contextual refusal, payment and policy rules.
4. The planner validates the action against current brand policy, NDR reason and TMS capabilities. The customer reviews a concrete proposal.
5. An explicit confirmation accepts the current proposal version. The transaction records the action identity and queues durable work.
6. The executor checks authorization again, sends the request with its persistent idempotency key, and records the scoped receipt or uncertainty. The evaluator HTTP path waits for applicable work through this same executor.
7. The timeline joins decision, confirmation, attempts and outcome evidence. The console distinguishes contacted, verified resolution, and downstream confirmed rescue. Its resolution measures start from first NDR failure and initial outreach respectively.

## Reliability

Polling is the active ingestion path. Open and closed feeds are paginated under durable leases and checkpoints. A PostgreSQL budget coordinates requests across workers and web handlers by credential. The official quota is 30 requests per minute per key. The default scheduler reserves fewer requests, honors `Retry-After` and bounds retry/backoff with jitter.

A worker can restart and recover expired job and action leases. The ledger commits before HTTP and uses immutable payload identity, a stable remote key and a fence for completion. A lost response triggers reconciliation or bounded replay of the same protected action where allowed. Ambiguous results stay uncertain for review. A fresh action is blocked while an incompatible write is unresolved. A remote status or ordinary shipment event without attribution cannot prove a particular write.

## Security and privacy

Credentials and encryption material stay server-side. Tenant predicates, scoped credentials and composite foreign keys protect application data. The local gateway masks personal data before inference. Transcripts are encrypted and displayed through authorized, masked and audited projections. Customers exchange expiring private invitations for scoped sessions. Hosted staff requests require gateway identity and server-only proof. Local sandbox access is scoped to loopback and the dedicated application database.

STOP suppresses further outreach and queues TMS opt-out. Takeover suspends automation. The model has no write authority and receives bounded data and field references. It cannot promise refunds or discounts. Supported prepaid switching changes payment mode through the TMS; payment collection and payment verification are outside the chatbot.

## Evaluation architecture

The benchmark checks the 300 official labeled conversations in `rf_eval`. The genuine local mode uses the production classifier and shared agent with simulated TMS. Controlled mode supplies fixed decision logic for regression checks. Gold labels are used by the scorer after each replay. Live sandbox checks require separate approval and evidence. Outcome accuracy, safety, authorization and costs are reported separately. Cost per confirmed rescue depends on delivery evidence.

The flag-gated [mandatory endpoints](docs/requirements.md) accept `POST /api/eval/conversations` and `POST /api/eval/conversations/{id}/messages` independently of staff authentication. The first uses the supplied evaluator key for TMS reads; subsequent turns use the scoped expiring credential and shared agent. Applicable writes complete before the successful response. The [test report](docs/test-report.md) separates simulation results from authenticated sandbox evidence.

## Engineering trade-offs

The five-day scope prioritized a verified NDR workflow over additional channels. CPU-only local inference limits provider spend, while deterministic validation and explicit consent guard writes. Polling reconciles missed feed events without a public webhook receiver. PostgreSQL handles jobs and persistence without a separate queue. The private web chat avoids an external WhatsApp integration. The TMS owns prepaid payment delivery; no payment gateway or outbound voice integration is shipped.

## Deployment

The [Dockerfile](Dockerfile) builds one image for [production Compose](compose.production.yaml). Separate services run Next.js and the continuously running Node worker. Run the one-off migration before starting them and provision staff accounts through the separate operator job. The web service listens on host loopback behind the HTTPS gateway, and the worker exposes no public port. Both use the same externally managed private TLS PostgreSQL database and matching stable server settings. An optional separate report database supplies tenant-bound historical summaries. Local `rf_app` holds operational data, `rf_eval` isolates the benchmark and `rf_demo` holds simulation fixtures. The local [Compose file](compose.yaml) is a validation stack.

The [production Amplify app](https://rescuflowai.amplify.app/ops) reaches private PostgreSQL through its authenticated Lambda bridge. The evaluator uses a dedicated writable database on the same PostgreSQL instance, separate from the historical Ops data. A supervised worker uses the existing job queue. [Deployment runbook](docs/deployment.md)
