# Run RescueFlow and test every application route

For the real sandbox and evaluator, follow the [manual evaluation runbook](manual-evaluation.md).

Use PowerShell in the existing checkout. These steps need Node 24, npm and the existing local PostgreSQL tools. For a fresh checkout install locked dependencies with npm ci, configure PG_BIN for PostgreSQL 17 and keep raw inputs private. Do not reinstall into a working project. Never place a real customer record, TMS key or OpenAI key in the demo.

## Local interactive demo

One-command startup on the prepared computer is npm.cmd run demo:local. This uses local TF-IDF inference and simulated TMS. The equivalent separate steps follow.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
npm.cmd run local:db
npm.cmd run build:release
npm.cmd run demo
```

Leave that window running. The demo runs the Next frontend with a local synthetic service on port 3211 and uses a private PostgreSQL tenant. It needs port 3212 for its internal Next server. Never expose either port to the Internet. In a second PowerShell window in the project directory run

```powershell
Start-Process -FilePath 'http://127.0.0.1:3211/'
Start-Process -FilePath (Resolve-Path 'private/local-rescue-v1/open.html').Path
```

Open private/local-rescue-v1/desk.json privately in the editor for the local administrator or operator login. Do not paste or screen-share it. Use administrator for the full demonstration. Use the exact numeric hostname consistently.

1. Open /ops/inbox. Choose an open welcome or handoff record. Expand **Customer chat invitation**. Copy the active link or use **Replace and copy** to invalidate the previous invitation and sessions. Use a private browser profile for the customer. **Record manual sharing** only after deliberately distributing a link. It tracks an operator assertion. No message is transmitted.
2. Paste the link into an InPrivate window. The fragment disappears after exchange. In the welcome scenario choose Reschedule, an offered day, Evening, Review details and Confirm. Verify the booking notice, reopen the staff record, inspect timeline and check that booking alone does not count as physical rescue.
3. Test denial with an unused active scenario. Open the same invitation twice in separate private profiles. The second exchange must fail. Revoke access from the desk on a still-open case and reload the customer page. Confirm history remains in the desk.
4. Test takeover with **sync**. Request human help, take ownership, send a staff reply, then release control if eligible. Check that automated replies pause. Use the separate **stop** case for STOP and inspect suppression. A regular operator needs assignment to retrieve an invitation. Supervisors and administrators can issue it without taking over.
5. The launcher presents other scenarios. Use **address** for Hindi address review, **prepaid** for “Can I pay through UPI?”, **tamil** for “இன்று கிரிக்கெட் போட்டி யார் வென்றது?”, **return** for persistent refusal, **uncertain** for a lost response, **failure** for invalid or unserved pincodes, and **expiry** for deliberate denial. Additional scenarios cover help, closed conversations, offline reload, stale tabs, session expiry, narrow layout, operator transfer and safe text rendering. Use synthetic values only.
6. For a fresh set run `npm.cmd run demo:refresh` in the second terminal and reopen the launcher. This rotates all demo links and sessions. Old launcher links may have expired or been replaced individually. Close private windows between scenarios because cookies are shared within a profile. Stop the demo with Ctrl+C before another production build.

## Pages and API checks

Open the page paths below on http://127.0.0.1:3211. The separate managed service checks run in test:deploy. The demo deliberately blocks most other API paths. A protected route may return denial on direct navigation.

Path | How to exercise it | Expected result
---|---|---
/ | Open the Ops Console and enter operator credentials if prompted | Staff session and overview on the same URL
/chat | Use a fresh private link. Also try a fresh profile with no link | Scoped conversation or access denial
/ops | Review KPIs and expand the cost breakdown | Distinct shipments, contact and delivery evidence
/ops/shipments and /ops/shipments/[record] | Filter by reason, select a row | Shipment, policy, action, outcome and timeline
/ops/inbox and /ops/inbox/[record] | Select a live thread | Private link, takeover and reply controls subject to role
/ops/shipments | Apply the priority filter | View escalated, overdue or uncertain cases
/ops | Apply dates and language | IST cohort breakdown and resolution metrics
/ops/brands | Compare administrator and operator | Admin edits only. Avoid changing shared demo policies during regression
/ops/evaluation | Sign in as administrator | Read-only history when configured
GET /api/health | Open on the demo origin | Basic application status
GET /api/health/live | Managed deployment suite | 200 while process responds
GET /api/health/ready | Managed deployment suite | 200 with configured or unavailable AI, 503 on missing schema
GET /api/customer | Open a valid chat and observe its refresh | Scoped snapshot using HttpOnly session and chat header
POST /api/customer | Exchange a link and submit review, edit, confirmation, help or STOP in chat | Server checks origin, thread, version and proposal
POST /api/ops | Login, view, invite, take over, release, message, request evidence, close, edit a brand or logout | Server checks desk header, origin, role and session
POST /api/eval/conversations | Enabled isolated tests send awb and tms_api_key | HTTP 200 with conversation_id and messages[].text, 404 disabled
POST /api/eval/conversations/{id}/messages | Enabled isolated tests send text | HTTP 200 with messages[].text, 404 disabled

Use the browser Network panel for status codes only. Do not export requests, cookies, traces, invitation fragments or response bodies. A GET navigation to a POST-only endpoint does not test the contract. There is no public TMS webhook endpoint.

## Automated verification in the project directory

Run these sequentially with the interactive demo stopped. Edge is required for the indicated browser commands. The database suites create disposable clusters. The deployment suite starts and stops real compiled services on isolated ports. Controlled evaluation requires the private pilot files and rf_eval.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:db
npm.cmd run build:release
npm.cmd run test:deploy
$env:BROWSER_CHANNEL = 'msedge'
npm.cmd run e2e
npm.cmd run test:chat
npm.cmd run evaluate -- controlled
npm.cmd run evaluate -- local
npm.cmd run evaluate:holdout
```

The enabled evaluator tests use isolated SDK and TMS transports in tests/postgres/agent.test.ts. No key or paid call is needed. The official sandbox's eleven operations are external dependencies. The [TMS map](milestone-9b-audit.md) and tests/unit/tms.test.ts cover transport behavior. Optional `npm.cmd run tms:check` makes a public documentation GET only. Do not pass provisioning, authentication or write flags during the offline rehearsal.

For the actual hosted architecture see [deployment](deployment.md). The existing demo and managed release have independent startup paths. Use the same compiled release on web and worker. With the hosted web environment injected, `npm.cmd run check:judging` checks public routes and local dependencies. It should fail on a demo or an unconfigured computer. Never switch on public judging access merely to make this check pass.
