# Operations command center

## Participant demo

In the existing workspace use Node 24. Start the local cluster with `npm.cmd run local:db`, build with `npm.cmd run build` and start with `npm.cmd run demo` if it is stopped. The launcher is **private/local-rescue-v1/open.html**. Open the file with a browser, outside any editor source preview. The file is a complete HTML document with a no-referrer policy. Keep this file and the entire private directory private. Launching the demo again rotates all demonstration customer sessions and invitations.

Open http://127.0.0.1:3211/login. Select the appropriate account from the local ignored **private/local-rescue-v1/desk.json** and type the login and password directly into the browser. The two accounts use generated credentials, one for an operator and one for an administrator. Never paste them into an issue or commit them. No production accounts are created. In a separate window open **sync** in the launcher and request a person. Open Inbox and select the latest sync conversation. Compare the last four reference characters, take ownership, explicitly open messages and send a reply. Try STOP on the customer side. Use **handoff** for a release test. Use **expiry** for expected rejection. Each customer scenario uses a fresh, single-use invitation. Opening a second customer chat in the same browser profile replaces the customer cookie. The desk cookie remains separate.

If invitations expire, use `npm.cmd run demo:refresh` while the current demo is running, then reload the launcher. This revokes earlier demo customer sessions too. The standalone harness uses rf_demo and ports 3211/3212. Browser tests use their own rf_demo tenant with random identity, private/browser and ports 3221/3222. Rebuild before running tests if source changed. Demo fixture history persists. The simulated failed job is a seeded test row. Other sample conversation states exercise the existing Agent and ownership services. No external API calls are required.

## Protected routes and access

| UI | Purpose |
| --- | --- |
| /login | Staff login |
| /ops | Overview with cohort filters |
| /ops/shipments | NDR list, including cases awaiting initialization |
| /ops/shipments/[record] | Shipment, decisions, conversations and timeline |
| /ops/inbox and /ops/inbox/[record] | Conversation list and selected thread |
| /ops/priority and /ops/priority/[record] | Ranked cases |
| /ops/analytics | Cohort comparisons |
| /ops/brands | Read policies, administrator edits |
| /ops/system | Database and integration observations |

The opaque route reference is the NDR UUID. This keeps AWBs and filters out of request paths. Pages contain a shell. The server authenticates every POST to /api/ops and the shell sends unauthenticated users to login. The tenant comes from server configuration. Use APP_BASE_URL matching the browser origin. Require JSON, exact Origin and x-rescue-ops set to 1. Reads also use POST to keep search data out of query strings. Body cap 32 KiB. Responses use no-store. Cookies use HttpOnly, SameSite Strict, Path=/ and a maximum of eight hours. HTTPS adds Secure and a __Host- prefix. HTTP is loopback-only. Password verification uses Accounts and scrypt. Login limits are six per normalized account and twenty per tenant per minute. Authenticated requests have a shared limit of 120 per session per minute. Sign out revokes the server session.

Commands are login (login and password), logout, view (screen, filters, optional record, reveal, older and events), brand (validated policy), takeover, release, close, evidence and message. Conversation commands carry a UUID, version and request UUID. Only message takes text. Accounts and the locked conversation services enforce ownership. A supervisor or administrator may assume another assignment. The assigned person must send replies. No privileged shipment execution or manual success endpoint exists. Takeover withdraws unsent proposals, protects uncertain results and suppresses stale generation. Release requires an eligible active thread. Closing does not count as resolution. Reconciliation requests go through the durable job queue. The original evaluator routes do not depend on operator login.

Operators see a private last-sender preview. The assigned operator, supervisor or administrator can explicitly open history for delivery review. Private reads are audited, including refreshes. Messages use React text rendering. A hidden tab drops revealed history. Decisions show stored intent, language, requested field when recorded, proposal kind, confirmation status, serviceability events and ledger disposition. No prompts or hidden reasoning. Full proposals may be inspected through authorized messages. Missing attempt numbers, courier remarks, payment modes and historical serviceability records remain unknown.

## Work queues

Exact reference, brand, reason, language, owner, conversation, resolution, priority and inclusive IST dates are server filters. Pages contain 20 records. Sort by activity, origin, reference or priority. In-session filters survive opening a record and returning to the list. Message pages contain 40 messages, newest page first with ascending sequence within each page. The shipment-event mirror is read once in chronological order with a stable ID tie-breaker and 50 events per page. Events distinguish attempts, verification and review. Only stored events can appear.

Uncertain writes are Critical. High includes escalated conversations (including no reply and explicit requests), dead jobs, failed writes and temporarily unavailable pincode verification. Other open cases older than two hours are Review. Sort within each rank by oldest origin then ID. The header count covers escalated and uncertain conversation states. The queue includes additional exceptions. These are deterministic rules.

Brand identity remains the established feed key. Administrators can edit tone, brief or standard opening, languages, allowed actions and active status. The database records policy and actor together. Mandatory STOP, scheduling, proposal and dispatch checks remain in force.

## Metrics

Default window is all tenant NDRs. Optional filter dates use attempt time with discovery as fallback for cohort placement. The selected group includes repeat NDRs. Headline shipment counts deduplicate shipment IDs. Daily and categorical charts count reports and group by origin day, even when the reply arrived later. Up to 30 active days or largest groups per dimension. A missing day is omitted.

| Measure | Calculation |
| --- | --- |
| Outreach initiated | First recorded publication in the web inbox. No external message or read receipt is inferred |
| Contacted | A customer replied. Compare this definition with the 35% baseline |
| Responded | Shipment has a recorded customer reply |
| Resolved | Shipment has a ledger-verified resolution timestamp |
| Rescue initiated | Successful reattempt, address or payment-mode ledger action on a selected case |
| Rescue initiation proxy | Distinct initiated shipments divided by all distinct selected shipments |
| Confirmed rescued | Uncontradicted downstream delivery after verified recovery |
| Confirmed rescue rate | Confirmed rescued divided by all selected shipments, withheld if no downstream evidence |
| RTO rate | Confirmed downstream returns divided by shipments with a known downstream result |
| Reattempt success | Deliveries after accepted reattempts divided by accepted reattempt shipments with later delivery or return evidence |
| Median time | Median interval from earliest selected failure (discovery fallback) to first verified resolution per shipment, excluding reversed times |
| Human assistance and uncertain | Current escalated reports and cases with uncertain execution |
| Estimated AI cost per rescue | Attributable priced OpenAI usage in USD divided by confirmed rescues, only with complete pricing and a positive denominator outside simulation |

Conflicting downstream evidence is excluded. No estimated savings. Four-week targets are comparison references. Both desk and Operations.metrics use replies as successful contact. The existing SDK usage estimates do not verify actual invoices.

## Health and limitations

Refresh at four seconds after each completed view, up to 360 cycles, with backoff to 30 seconds and manual refresh after five failures. Hidden tabs pause. Each tab adds query load. Session revocation is enforced on the next request. System health reports jobs, leases, last completed job, feed checkpoint and reconciliation counts. Without an independent worker heartbeat a lease cannot prove worker health. TMS and genuine AI verification stay unverified. No probes are sent. No external credentials, deployment, real delivery evidence, native-language review or full evaluation are claimed.

Migration 005 adds restricted desk audit storage, indexes and a trigger for completed feed cycles. Earlier cycles have unknown completion times. Production needs managed provisioning, permissions, retention, proxy log redaction, monitoring and independent accessibility testing. Role and tenant guards are enforced in server services. No database RLS deployment is claimed.

## Local performance

Windows, PostgreSQL 17.12, separate disposable cluster, 2,000 synthetic open NDRs awaiting conversation initialization plus one baseline case. Five successive 20-row pages through the authenticated handler filtered by brand, reason, language, pending resolution and unassigned state took 47, 44, 45, 44 and 50 ms. Median 45 ms. EXPLAIN ANALYZE with buffers on the first page measured 3.883 ms planning and 40.707 ms execution with index, index-only and sequential scans, nested loops and top-N sorting. No network or browser time included. This small local sample does not establish production throughput.


## Tracked project tree

105 files. Private local data, installed dependencies and generated builds excluded.

```text
.env.example
.gitignore
AGENTS.md
ARCHITECTURE.md
README.md
docs/
  agent.md
  ai-usage-log.md
  compliance.md
  conversations.md
  customer.md
  database.md
  dataset-analysis.md
  decisions.md
  discovery.md
  hardening.md
  milestone-2-acceptance.md
  operations.md
  project-status.md
  reference/
    tms-api-official.md
  requirements.md
  roadmap.md
  test-report.md
  tms-contract.md
  traceability-matrix.md
  worker.md
eslint.config.mjs
next.config.ts
package-lock.json
package.json
playwright.chat.config.ts
playwright.config.ts
postcss.config.mjs
scripts/
  demo.mjs
  evaluate.mjs
  inspect.mjs
  local-db.mjs
  purge.mjs
  smoke.mjs
  test-db.mjs
src/
  app/
    api/
      customer/
        route.ts
      eval/
        conversations/
          [id]/
            messages/
              route.ts
          route.ts
      health/
        route.ts
      ops/
        route.ts
    brand.tsx
    chat/
      chat.css
      details.tsx
      labels.ts
      page.tsx
      session.ts
    delivery.tsx
    globals.css
    layout.tsx
    login/
      page.tsx
    ops/
      [[...path]]/
        page.tsx
      console.tsx
      ops.css
      records.tsx
      shared.ts
      summary.tsx
    page.tsx
  lib/
    ai/
      agent.ts
      copy.ts
      evaluator.ts
      provider.ts
    config/
      schema.ts
      server.ts
    conversations/
      access.ts
      operations.ts
      policy.ts
      records.ts
      service.ts
    customer/
      http.ts
    db/
      store.ts
    jobs/
      handlers.ts
      queue.ts
      worker.ts
    ops/
      http.ts
      queries.ts
    policies/
      schedule.ts
    security/
      gateway.ts
    tms/
      actions.ts
      client.ts
      schemas.ts
supabase/
  migrations/
    001_tms.sql
    002_conversations_jobs.sql
    003_ai.sql
    004_integrity.sql
    005_operations.sql
tests/
  customer/
    chat.spec.ts
    ops.spec.ts
  decisions.ts
  e2e/
    home.spec.ts
  integration/
    health.test.ts
  postgres/
    agent.test.ts
    conversations.test.ts
    ledger.test.ts
    restart.test.ts
    support.ts
  unit/
    agent.test.ts
    foundation.test.ts
    hardening.test.ts
    tms.test.ts
tsconfig.json
tsconfig.worker.json
```

## Milestone changes

A means added. M means modified.

```text
M	ARCHITECTURE.md
M	README.md
M	docs/ai-usage-log.md
M	docs/compliance.md
M	docs/customer.md
M	docs/database.md
M	docs/decisions.md
A	docs/operations.md
M	docs/project-status.md
M	docs/requirements.md
M	docs/roadmap.md
M	docs/test-report.md
M	docs/traceability-matrix.md
M	next.config.ts
M	package.json
M	playwright.chat.config.ts
M	scripts/demo.mjs
M	scripts/local-db.mjs
M	scripts/test-db.mjs
A	src/app/api/ops/route.ts
M	src/app/globals.css
A	src/app/login/page.tsx
A	src/app/ops/[[...path]]/page.tsx
A	src/app/ops/console.tsx
A	src/app/ops/ops.css
A	src/app/ops/records.tsx
A	src/app/ops/shared.ts
A	src/app/ops/summary.tsx
M	src/app/page.tsx
M	src/lib/ai/agent.ts
M	src/lib/conversations/operations.ts
M	src/lib/conversations/policy.ts
M	src/lib/conversations/service.ts
M	src/lib/customer/http.ts
A	src/lib/ops/http.ts
A	src/lib/ops/queries.ts
A	supabase/migrations/005_operations.sql
M	tests/customer/chat.spec.ts
A	tests/customer/ops.spec.ts
M	tests/postgres/agent.test.ts
M	tsconfig.worker.json
```

## Synthetic screenshots

```text
D:\Inida AI Open Hackathon\private\screenshots\ops-1280.png
D:\Inida AI Open Hackathon\private\screenshots\ops-1440.png
D:\Inida AI Open Hackathon\private\screenshots\ops-320.png
D:\Inida AI Open Hackathon\private\screenshots\ops-375.png
D:\Inida AI Open Hackathon\private\screenshots\ops-390.png
D:\Inida AI Open Hackathon\private\screenshots\ops-768.png
D:\Inida AI Open Hackathon\private\screenshots\ops-analytics.png
D:\Inida AI Open Hackathon\private\screenshots\ops-brands.png
D:\Inida AI Open Hackathon\private\screenshots\ops-detail.png
D:\Inida AI Open Hackathon\private\screenshots\ops-filtered.png
D:\Inida AI Open Hackathon\private\screenshots\ops-inbox.png
D:\Inida AI Open Hackathon\private\screenshots\ops-login.png
D:\Inida AI Open Hackathon\private\screenshots\ops-navigation.png
D:\Inida AI Open Hackathon\private\screenshots\ops-overview.png
D:\Inida AI Open Hackathon\private\screenshots\ops-priority.png
D:\Inida AI Open Hackathon\private\screenshots\ops-shipments.png
D:\Inida AI Open Hackathon\private\screenshots\ops-sync-customer.png
D:\Inida AI Open Hackathon\private\screenshots\ops-sync-desk.png
D:\Inida AI Open Hackathon\private\screenshots\ops-system.png
D:\Inida AI Open Hackathon\private\screenshots\ops-takeover.png
D:\Inida AI Open Hackathon\private\screenshots\ops-timeline.png
```

## Milestone 8 administrator reports and worker status

Open /ops/evaluation after administrator login. Select a run to inspect the mode, grouped outcomes, safety, costs, latency and the first twelve failures. The API rejects operators and omits case rows and individual provider calls. Follow the [CLI guide](evaluation.md) to launch or export results. On the system screen, a heartbeat younger than 45 seconds indicates availability. Missing data is unavailable. Old or future timestamps are stale. The worker loop targets a ten-second interval. Long jobs can delay it. A recent heartbeat cannot establish successful job completion. Check pending, failed and uncertain counts separately. The local demo records its own simulation heartbeat.

## 9C invitation and measurement guide

An administrator or supervisor can use Customer chat invitation on an eligible case. Regular operators need assignment. Copying an invitation does not distribute it. Record manual sharing only after sharing through an authorized private channel. This assertion is separate from generation, first published message and actual reply. Replacement or revocation invalidates all links and sessions for this case. Revoke can act on a stale view after a new reply, with fresh role and ownership checks. Telegram, WhatsApp and SMS are not contacted. No token should appear in screenshots, logs or analytics. A private fragment is exchanged once, then removed. The session ends at the earlier of invitation expiry and one hour. Reload after expiry requires a replacement link. History remains intact.

Filters use failure time or discovery time when missing, with inclusive IST calendar dates. Measures count distinct shipments in the selected cohort. A group can overlap another group if a shipment has multiple reports. Contact rate and resolution rate divide respective distinct counts by eligible shipments. Count an opt-out when the case is OPTED_OUT and a takeover when a takeover event exists. Separate reattempt, address and prepaid counts require SUCCEEDED, as does RTO initiation. Pending means an initiated rescue with no subsequent qualifying terminal observation. Confirmed RTO requires downstream evidence. Review the known-outcome count with the rate. No evidence produces a dash. Queue and help figures are counts of cases.

Cost estimates use total priced OpenAI usage for selected cases multiplied by USD_TO_INR. Add each configured INR allocation times the number of distinct eligible shipments. Divide the complete total by distinct successful rescue-action shipments or confirmed rescued shipments respectively. Any missing component, incomplete price coverage or zero denominator withholds the corresponding estimate. Above ₹10 per confirmed rescue, inspect cost drivers and delivery evidence coverage. No invoice or realized savings claim.
