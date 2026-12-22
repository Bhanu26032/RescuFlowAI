# External verification and release prerequisites

The participant opened the [official sandbox reference](reference/tms-api-official.md) in a browser. A limited Codex lookup still failed for d1koyi9gmfyw6w.cloudfront.net. This may be environment-specific. No authenticated schemas, remote writes, lost responses or deliveries were verified. Keep observations separate in [the contract](tms-contract.md).

From ordinary Windows PowerShell run npm.cmd run local:db then npm.cmd run tms:check once. Stop on DNS failure. If the host resolves and isolated tenant creation is authorized, run npm.cmd run tms:check -- --create-isolated-tenant once. It refuses overwrites and saves a recognized credential only in private/local-rescue-v1/sandbox.env. The api_key response spelling is provisional. An uncertain creation needs manual review before retry. Use a dedicated authorized sandbox credential only, never a participant's active shipment tenant.

After a successful approved provider smoke, confirm separate API spending and sandbox write authorization. Check that tomorrow is an allowed IST delivery day. With [pricing and credentials](evaluation.md) configured, use

```powershell
$env:EVAL_RUN_ID = [guid]::NewGuid().ToString()
npm.cmd run evaluate -- live --approve-api-spend --approve-sandbox-writes
```

This bounds listing checks to two pages per status and uses five synthetic scenarios for the five mutation types. Verify synthetic identity, AWB lookup, shipment timeline, pin check, idempotency evidence and the shared 30/minute budget. Stop at the first unresolved case. Existing response validators and timeline fields remain provisional. Record only reviewed field names and types. Never provide raw payloads or credentials. An independent live evaluator check is still required on fresh synthetic records. The CLI exercises the agent directly. With ENABLE_EVAL_API=true in an isolated server, use [the evaluator requests](requirements.md) over a private connection, verify response keys, action completion and timeline, then disable the flag. No staff login is required for the two evaluator routes.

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
