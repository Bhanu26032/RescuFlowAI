# Runtime configuration

Inject values at runtime through the host secret manager. Build with no environment file. Never use NEXT_PUBLIC_ for credentials. Keep the existing private sandbox credential and provisioning guard outside images. No API or database credential belongs in a command line, URL log, screenshot or issue.

Name | Purpose and runtime | Development | Hosted | Default | Confidential
---|---|---|---|---|---
RF_RUNTIME | Service and job isolation | unset or validation in isolated tests | required, hosted | unset | no
NODE_ENV | Service mode | set by tools | production via launchers | tool-defined | no
PORT | Web listener and local HTTP probe | optional | optional | 3000 | no
APP_BASE_URL | Web and worker origin | optional | required, exact HTTPS origin without path or trailing slash | http://localhost:3000 in dev | no
DATABASE_URL | Service and account role, PostgreSQL URL | DB features | required | none | yes
DB_CA_PEM | Trusted CA for managed clients including migration and reporting | optional | required for private CA | system trust | integrity-sensitive
DB_POOL_MAX | Connections per service process | optional | optional, 1–40 | 8 | no
MIGRATION_DATABASE_URL | Direct DDL connection for migration job only | managed tests only | required for job | none | yes
DB_RUNTIME_ROLE | Precreated login receiving application grants | managed tests only | required for job | none | internal
OPERATOR_LOGIN / OPERATOR_PASSWORD / OPERATOR_ROLE | One-off account job only, unique login, 12–256 character password, operator or supervisor or administrator | managed tests only | required for job | none | yes
APP_ENCRYPTION_KEY / SESSION_SECRET | Independent random secrets of at least 32 characters per environment, used by service configuration | secured features | required | none | yes
TMS_BASE_URL | Fixed server origin | TMS features | required | set https://d2fx6o52qv8n2b.cloudfront.net | no
TMS_API_KEY | Existing scoped credential in services | TMS features | required | none | yes
WORKER_POLLING | Worker feed scheduling | optional | opt-in only | false | no
POLL_INTERVAL_SECONDS | Worker feed interval | optional | optional | 300 | no
WORKER_CONCURRENCY | Worker loops per instance | optional | optional, 1–8 | 2 | no
REMINDER_DELAY_MINUTES / ESCALATION_DELAY_MINUTES | Outreach timers | optional | optional | 45 / 30 | no
ENABLE_EVAL_API | Web evaluator gate | optional | opt-in only | false | no
EVAL_HTTP_MS / EVAL_JOB_MS | HTTP and job deadlines | optional | optional | 95000 / 65000 | no
OPENAI_API_KEY | Server and paid CLI provider access | provider only | only for explicit openai mode | absent | yes
OPENAI_MODEL | Provider model | with key | with key | none | internal
AI_CONTEXT_WORDS | Provider history bound | optional | optional, 8–128 | 48 | no
AI_INPUT_USD_PER_M / AI_OUTPUT_USD_PER_M / AI_PRICING_DATE | Verified prices per million and ISO date | optional group | optional group with AI, required for paid benchmark | no estimate | internal
EVALUATION_DATABASE_URL / EVALUATION_TENANT_ID | Optional desk reporting, separate read-only database and matching tenant UUID | optional pair | optional pair on web | disabled | yes
AI_PRICING_VERIFIED_MODEL / AI_CACHED_INPUT_USD_PER_M | Paid CLI pricing confirmation and cache rate | model required, rate optional | omit | normal input rate for cache | internal
EVAL_MAX_USD / EVAL_RUN_ID | Approved spend cap and single run UUID | paid CLI only | omit | no approval | internal
VALIDATION_DB_PASSWORD / VALIDATION_TMS / VALIDATION_KEY / VALIDATION_SESSION | Four independent random hex strings | Compose only, required | omit | none | yes
PG_BIN / BROWSER_CHANNEL | Local PostgreSQL binaries and Playwright browser | optional | omit | private Windows tools and configured browser | no
RF_BROWSER_TEST / RESCUE_TEST_PORT / RESCUE_TEST_PASSWORD / RESCUE_FIXTURE_SEED / RESCUE_TIMINGS | Test harness flags, disposable DB and timings | harness only | omit | unset | yes
NEXT_TELEMETRY_DISABLED | Next telemetry choice | optional | image sets 1 | tool-defined | no

Use independent DB roles, encryption keys and provider projects across environments. Keep encryption keys backed up separately. Changing the TMS credential changes tenant binding. Reconcile suppression and uncertain actions before rotation. Opaque session secrets issued at sign-in are random and stored by digest. SESSION_SECRET is a required configuration guard, not a cookie signing mechanism. Deployment isolation also depends on correct secret assignment. Runtime validation cannot identify an arbitrary reused credential by its value.

## 9C additions

Name | Runtime | Purpose | Development and hosted defaults | Confidential
---|---|---|---|---
INVITATION_MINUTES | Worker and web | New access link lifetime, 1–1440 minutes | Optional, 60 | no
ALLOW_UNBRANDED | Worker and web | Explicitly allow onboarding a record with no brand under Default | Optional, false. Enable only after approval for an unbranded feed | internal
USD_TO_INR | Web | Positive exchange rate applied to priced AI usage | Optional, unavailable | internal
HOSTING_INR_PER_SHIPMENT | Web | Hosting allocation per eligible shipment | Optional, unavailable | internal
MESSAGING_INR_PER_SHIPMENT | Web | Messaging allocation per eligible shipment | Optional, unavailable | internal
OTHER_INR_PER_SHIPMENT | Web | Other operational allocation per eligible shipment | Optional, unavailable | internal

Use verified figures for a common reporting period. Explicit zero is valid for an allocation only where supported. Keep service settings consistent across replicas. Costs are withheld in simulation.

## 9D local provider

Use AI_PROVIDER=local and AI_MODEL=rescue-tfidf-knn-v1. Leave OpenAI credentials and prices absent. Unknown providers and mismatched local model identifiers fail validation. AI_PROVIDER=openai is a separate, potentially billable opt-in. Keep it disabled. See [the agent](agent.md) and [Amplify constraints](deployment.md). The local demonstration always uses the embedded classifier. The simulator replaces TMS only.
