# External verification and release prerequisites

## Sandbox origin correction · 22 December 2026

[Authenticated read verification](tms-contract.md) succeeded with one dedicated tenant on https://d2fx6o52qv8n2b.cloudfront.net. Reuse that credential and retain the private attempt record. The prior DNS incident is historical. Live shipment mutations, genuine provider use, external evaluator and delivery evidence remain pending.

## Read-only network checks

Use the following from the project root in the target network environment. The default check needs no database, credentials or OpenAI access. It builds the existing worker code, uses the official HTTPS root with a ten-second deadline and checks eleven operation markers plus Bearer and Idempotency-Key. A successful marker check does not establish response schemas or exact document equality.

```powershell
npm.cmd run tms:check
```

Stop on DNS failure. Do not loop. For a future runtime with the compiled worker available, run `node --conditions=react-server scripts/tms-check.mjs` directly. Run this from a trusted shell with the same DNS and egress policy as the application. No deployment or public-facing diagnostic route is required.

Only with the first check successful and an authorized dedicated sandbox key in the process environment as TMS_API_KEY or private/local-rescue-v1/sandbox.env, run

```powershell
npm.cmd run tms:check -- --authenticated
```

This mode preflights the credential before network access, checks the public documentation without authorization, then issues one authenticated GET of /v1/ndr?status=open&page=1&per_page=1. Only endpoint paths without query values, HTTP statuses and diagnostic summaries are printed. Empty pages cannot verify individual NDR fields. The credential in the process environment takes precedence. Never share the key, browser profile, API response or network trace.

| Signal | Interpretation |
| --- | --- |
| DNS_FAILURE | The runtime could not resolve the official name. Compare the target runtime with the participant browser before attributing a service outage. |
| CONNECTION_TIMEOUT or REQUEST_TIMEOUT | Connection establishment or the overall HTTPS deadline expired. A total deadline alone cannot identify the failed phase. |
| TLS_FAILURE or NETWORK_ERROR | Certificate or connection problem. Preserve verification and inspect permitted network access. |
| MISSING_CREDENTIALS or INVALID_CREDENTIAL_FORMAT | Local preflight stopped. Check the private configuration. |
| HTTP_ERROR | An HTTP response was received. Inspect the reported status. Redirects are refused. 202 does not confirm a completed operation. |
| DOCUMENTATION_MISMATCH, INVALID_JSON or INVALID_SCHEMA | The expected markers, JSON or provisional envelope were absent. Review sanitized contract evidence before adapting the client. |
| CREATION_BLOCKED or PRIVATE_STORAGE_ERROR | Review existing credentials and the private attempt record before any further action. |

This workspace already has a dedicated sandbox tenant. Do not provision another. Keep private/local-rescue-v1/sandbox.env and tenant-attempt.json private. The guard is local to this filesystem. Never reissue an uncertain provisioning request from another machine.

After a successful approved provider smoke, confirm separate API spending and sandbox write authorization. Check that tomorrow is an allowed IST delivery day. With [pricing and credentials](evaluation.md) configured, use

```powershell
$env:EVAL_RUN_ID = [guid]::NewGuid().ToString()
npm.cmd run evaluate -- live --approve-api-spend --approve-sandbox-writes
```

This bounds listing checks to two pages per status and uses five synthetic scenarios for the five mutation types. Verify synthetic identity, AWB lookup, shipment timeline, pin check, idempotency evidence and the shared 30/minute budget. Stop at the first unresolved case. Write acknowledgements and any per-key proof remain provisional. Record only reviewed field names and types. Never provide raw payloads or credentials. An independent live evaluator check is still required on fresh synthetic records. The CLI exercises the agent directly. With ENABLE_EVAL_API=true in an isolated server, use [the evaluator requests](requirements.md) over a private connection, verify response keys, action completion and timeline, then disable the flag. No staff login is required for the two evaluator routes.

## Human language review

Read the following scripted examples alongside the local Hindi address, Tamil schedule and Hinglish demos. Check dates, slots, address fidelity, register, natural refusal and STOP with fluent speakers before certification.

| Language | STOP acknowledgement | Polite close |
| --- | --- | --- |
| Hindi | संदेश बंद कर दिए गए हैं। | बातचीत यहीं समाप्त करते हैं। धन्यवाद। |
| Tamil | செய்திகள் நிறுத்தப்பட்டன. | இந்த உரையாடலை இங்கே முடிக்கிறேன். நன்றி. |
| Hinglish | Messages band kar diye hain. | Chat yahin khatam karte hain. Dhanyavaad. |

## Release planning only

- Run Next.js 16.5.3 with Node 24, npm.cmd run build and npm.cmd start. Run npm.cmd run worker in a separate persistent Node service with worker build tooling. Provide PostgreSQL with TLS, durable storage, backups, adequate connections, and migrations 001 through 006 in order.
- Configure APP_BASE_URL with HTTPS, DATABASE_URL, stable independent APP_ENCRYPTION_KEY and SESSION_SECRET, server-only TMS_BASE_URL, TMS_API_KEY and provider settings. Review .env.example for deadlines, polling, concurrency and reminder settings. Keep WORKER_POLLING and ENABLE_EVAL_API disabled until verified. Use a read-only reporting connection with EVALUATION_DATABASE_URL and EVALUATION_TENANT_ID for the authorized tenant only if needed.
- Check /api/health, administrator login, queue progress, heartbeat age, failure and reconciliation backlogs, external connectivity and secret recovery. Exclude private files, pilot, fixture runners, demo server and all simulations from production. Provisioning, publication and submission require separate approval.
- Defer outbound voice. It needs a funded authorized telephony provider, verified consenting destination, localized speech, STOP suppression, authenticated status events, retry and spend limits. Browser speech cannot establish call delivery. No calls or purchases were made.

## Milestone 9A release gates

Run these only under separate, explicit approvals. Keep synthetic data, scopes, keys and budgets distinct. Record sanitized status, timings and counts. Stop on unexpected writes, disclosure, authorization mismatch, timeouts or unknown receipts.

1. Follow [deployment](deployment.md) on a private host. Verify TLS, backups, shutdown, proxy redaction, grants, session expiry and unauthorized requests. Confirm egress using the read-only procedure above from a trusted checkout. No provisioning retries.
2. For AI, verify model access, retention, pricing and hard project limits. Follow [evaluation](evaluation.md) with a fresh approved budget and run UUID. Run `npm run smoke:ai -- --approve-api-spend` for the synthetic smoke suite. Review structured outputs, fallback, token accounting, privacy and charges before any separately approved genuine benchmark. SDK retries are off. Application code allows one retry for a transient error with a short wait, bounds requests and records usage when supplied. The benchmark cap does not govern web traffic. No provider approval means leave both provider settings absent and the gates closed.
3. For TMS writes first obtain explicit synthetic-only permission. Use the documented sandbox NDR operation with a persistent key per fresh scenario. Validate the actual response and restrict the allowlist to newly evidenced synthetic AWBs. Use separate shipments for reattempt, address after serviceability, prepaid, RTO and STOP. Exercise authorized confirmation and takeover, compare ledger and shipment timeline before and after each action. For lost responses reconcile before replay with the same key. Stop on ambiguous evidence. Never test against an existing customer shipment.
4. Webhook registration remains off. A public authenticated receiver is NOT IMPLEMENTED. Confirm the provider authentication and payload contract first. Implement verification, durable enqueue, deduplication, replay limits and rejection tests before registering a controlled HTTPS URL. Check ndr.created delivery, duplicates, invalid inputs and fallback polling against authorized synthetic events.
5. Only with approved provider spend and synthetic evaluator writes, set ENABLE_EVAL_API=true on the web service and supply both provider settings, tenant credentials, security settings and migrated database. Keep polling off. Use the [exact contract](requirements.md) without a dashboard session. Verify POST /api/eval/conversations with awb and tms_api_key, then POST /api/eval/conversations/{id}/messages with text. Check HTTP 200, opaque conversation_id at creation and messages containing text. Exercise scoped credential expiry, two keys, concurrency, repeated input, STOP, takeover, terminal disposition, delayed writes and uncertain recovery. Disable immediately after the approved window.

Local handlers use a 43-character capability, encrypted credential binding, HTTP 404 when disabled and JSON error codes for 400/413 invalid, 409 conflict, 429 rate_limited and 503/504 outcome_unverified. The supplied interface specifies no separate message retry ID. Identical text can be a legitimate second turn. Automatic HTTP replay is unsafe. Verify logical write deduplication independently. These error choices, internal states and local deadlines are engineering decisions. Official evaluator timing and acceptance remain unverified.
