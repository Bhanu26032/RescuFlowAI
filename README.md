# RescueFlow AI

RescueFlow AI helps Dellivery’s operations desk resolve non-delivery reports (NDRs). It ingests failed attempts from the TMS, starts a scoped WhatsApp-style web chat, collects and validates a customer decision, and writes the confirmed action back to the TMS. The Ops Console shows the shipment timeline, allows staff takeover, and distinguishes a confirmed TMS action from evidence of physical delivery.

## Stack

Next.js 16 App Router, React 19, TypeScript, PostgreSQL 17, and a standalone Node.js worker. The default AI combines an embedded TF-IDF nearest-neighbor classifier with local entity extraction and deterministic business rules. An optional OpenAI adapter requires separate provider credentials and spend approval. PostgreSQL stores jobs, confirmations, idempotency keys, timelines, and opt-outs. [Architecture](ARCHITECTURE.md)

## Local setup

1. Install Node.js 24, npm 11, and PostgreSQL 17 binaries. On Windows, use the prepared local binaries or set `PG_BIN` to their directory. Run `npm ci`.
2. Follow the [manual setup](docs/manual-evaluation.md) to configure private settings from [.env.example](.env.example) and reuse the authorized TMS tenant. Run `npm run local:db -- --configure-app` for the generated loopback databases and their migrations. This preserves an existing `.env.local`. For managed environments, use the separate `npm run db:migrate` job.
3. Obtain the pilot pack through the organizer’s authorized channel. Place `ndr_events.jsonl` and `sample_conversations.jsonl` in ignored `pilot/`. Run `npm run dataset` for aggregate inspection. The 2,000-event operational cohort comes from the regenerated TMS tenant seed. Keep the six journaled integration checks separate and use the 300 labeled conversations only in evaluation.
4. Start the web app with `npm run dev -- --hostname localhost --port 3000` and run `npm run worker` in a separate terminal. The local desk requires `ENABLE_SANDBOX_DESK=true` and the dedicated loopback `rf_app` settings. Enable feed polling only after authorizing the tenant and backlog. For an isolated demonstration with simulated TMS, use `npm run demo:local` after local PostgreSQL setup.

## Configuration and judge access

| Settings | Purpose |
|---|---|
| `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_SECRET` | Server-side database access and independent security configuration. Keep both secrets stable. |
| `APP_BASE_URL`, `TMS_BASE_URL`, `TMS_API_KEY` | Exact browser origin and existing sandbox connection. The official TMS origin is `https://d2fx6o52qv8n2b.cloudfront.net`. |
| `AI_PROVIDER=local`, `AI_MODEL=rescue-tfidf-knn-v1` | Embedded inference with no provider key. |
| `WORKER_POLLING`, `ENABLE_EVAL_API` | Feed scheduling and the two evaluator routes. Both default to disabled. |
| `RF_RUNTIME`, `OPS_PROXY_SECRET`, `EVALUATION_DATABASE_URL`, `EVALUATION_TENANT_ID` | Managed runtime, trusted staff gateway, and optional tenant-bound evaluation history. |

Open the [live Ops Console](https://rescuflowai.amplify.app/ops). In Shipments, select a record and choose **Open customer chat**. The browser opens the same customer chat interface with a session scoped to that shipment. Judge replies and simulated actions are stored in the isolated evaluation workspace. Official sandbox actions use separate authorization. The machine evaluator routes are disabled on the public judge URL and are available on managed deployments with `ENABLE_EVAL_API=true`. [Production Compose](compose.production.yaml) runs separate web and worker services against persistent private TLS PostgreSQL. [Deployment runbook](docs/deployment.md) · [Environment settings](docs/environment.md)

## Features and evidence

| Requirement | Implementation and verification |
|---|---|
| M1 Discovery | Users, manual workflow, pilot baseline, scope, metrics and risks. [Discovery note](docs/discovery.md) |
| M2 TMS | Polling, pagination, quota, retry and durable idempotency. Authenticated external reads and one same-key sandbox reattempt are recorded. [TMS evidence](docs/tms-contract.md) |
| M3 Agent | English, Hindi, Hinglish and Tamil, free text and contextual controls, confirmation and one reminder. [Customer guide](docs/customer.md) |
| M4 Write-back | Reattempt, address, RTO and supported prepaid change, with outcomes in a durable ledger and timeline. The targeted live address write was blocked by sandbox contact suppression. [TMS evidence](docs/tms-contract.md) |
| M5 Ops | Database-backed shipment list, filters, inbox, takeover and release, cohort counts, resolved and rescued metrics, and elapsed time. [Operations](docs/operations.md) |
| M6 Safety | Masked prompts and transcripts, tenant scope, private links, server-side keys, authorization and persistent STOP. [Hardening](docs/hardening.md) |
| G1 Evaluation | Official 300-case replay, outcome and language breakdowns, stored summaries and transparent cost denominators. [Methodology](docs/evaluation-methodology.md) |
| G2 Brand policy | Backend enforcement of tone, supported languages and allowed actions. [Traceability](docs/traceability-matrix.md) |
| Bonuses | Positive and negative sandbox pincode checks and native Hindi and Tamil replies are implemented. Outbound voice is unimplemented. [Evidence](docs/traceability-matrix.md) |

The latest stored genuine local replay, **24 December 2026 at 00:01 IST**, matched **300/300 outcomes (100%)** and recorded **300/300 safety checks** with **zero unauthorized writes**. It ran against simulated TMS from a worktree with uncommitted changes. The earlier baseline was 296/300. Local provider spend was **₹0**. Hosting, storage, messaging, and operations still contribute to cost. INR per confirmed rescue requires downstream delivery evidence. See the [sanitized results and test evidence](docs/test-report.md).

The mandatory interfaces are `POST /api/eval/conversations` and `POST /api/eval/conversations/{id}/messages`. They use the shared agent and evaluator-supplied TMS credentials. The full request and response contract is in [requirements](docs/requirements.md).

The sandbox can accept a booking or an RTO decision before physical delivery or return occurs. Prepaid mode and verified payment are tracked separately. See the [submission walkthrough](docs/manual-evaluation.md#submission-walkthrough).

## AI assistance

Codex assisted with implementation, test design, diagnostics and documentation across the database, TMS adapter, agent and operations UI. The participant supplied the project brief, ran and reported local checks, and reviewed the application’s workflows and UI. The [AI usage log](docs/ai-usage-log.md) records the work and its verification limits.
## Native and Docker workstation

Use the [workstation runbook](docs/workstation.md) to switch between npm and Docker Compose at `http://127.0.0.1:3215`. Both open the same login-free desktop sandbox against the existing PostgreSQL records and evaluation history. The runbook also covers fresh synthetic setup and the separate hosted security requirements.
