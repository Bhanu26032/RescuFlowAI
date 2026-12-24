# Customer chat · Milestone 6

## Try it on this Windows machine

Run these in the repository with Node 24 and the existing PostgreSQL binaries. No external account, messaging channel or purchase is needed.

```powershell
npm.cmd run local:db
npm.cmd run build
npm.cmd run demo
```

When the simulation is ready, open **D:\Inida AI Open Hackathon\private\local-rescue-v1\open.html** in Edge. Select one scenario at a time. Start with **welcome**, choose Reschedule, a day and a slot, review the proposed change and confirm. Reload the clean page to see the saved conversation. Invitations are single-use. Restart the demo with Ctrl+C and the last command to mint new ones. Do not share the launcher, invitation file or environment. The harness binds 127.0.0.1 on 3211 and uses Next on 3212. Use a private browser profile on a trusted device. Closing a tab alone does not revoke cookies.

| Launcher | What to check |
| --- | --- |
| welcome | Could not reach customer, English calendar and change control |
| tamil | Future delivery request, Tamil calendar and confirmation |
| address | Hindi address correction. Use 7, Oak Street, Beacon, Mockville and 654321 |
| failure | English address. Synthetic 111111 is unserved and 222222 fails verification |
| prepaid | COD unavailable, Hinglish payment mode proposal. No payment or link |
| return | Refused parcel, explicit return request or reschedule. Acceptance is separate from final return |
| uncertain | Confirm a new slot. The fixture loses the response. No booking success appears |
| help, stop | Request a person, or use Conversation options → Stop messages. Typed STOP also works |

Open the HTML using a web browser. A source editor will display markup. The complete HTML launcher also links to the [staff login](operations.md). Run npm run demo:refresh and reload the file to invalidate previous demo customer access and create new invitations. Tests now use separate ports and an isolated synthetic tenant.

The operator test uses an authenticated synthetic account and an explicit scripted message from a separate process. No automatic human reply is part of chat. The app records the request when nobody has taken over.

Use `npm.cmd run test:chat`. That command launches its own instance using the production build, claims fresh invitations and captures synthetic PNGs under ignored `private/screenshots/`. The database retains synthetic runs. Keep this directory and its backups private. Stop PostgreSQL separately with `npm.cmd run local:db -- stop` when finished.

## Trust boundary

- The landing page links to /chat. An authorized sender can construct /chat#<capability> with Accounts.issueCustomer. Issuing and distributing real links remains an operational task. The fragment keeps the invitation out of HTTP paths. The browser replaces the current history entry before posting it. The original link is sensitive until exchanged. No tracking scripts or persistent client message store.
- POST /api/customer accepts JSON with invite. Accounts.exchange atomically consumes the invitation, binds a fresh random cookie via a tenant-specific digest and caps access at the earlier of original expiry and one hour. HTTPS uses Secure, HttpOnly, SameSite Strict, Path=/ and the __Host-rf name. Plain HTTP is restricted to local development. Configure APP_BASE_URL to the exact origin. Use a dedicated HTTPS origin outside development.
- All requests require x-rescue-chat set to 1. Writes also require a matching Origin. GET /api/customer?after=N returns up to 100 ordered messages, a continuation flag, version, opaque thread scope, current state, supported languages, masked summary, actions, eligible dates, current proposal and verified outcome. The browser echoes x-chat-scope when known. Another invitation in the same profile replaces the cookie. An older open tab loses access on its next scoped request.
- After one unanswered reminder, the desk records a no-reply review. An open, automation-owned chat can still show eligible options and resume on the next reply. A customer-requested review, human-owned conversation, pending or uncertain write, closure and STOP retain their existing protections.
- The customer API sends applicable controls based on the case state, reason and brand policy. Calendar choices use the existing IST window, address changes require serviceability checks, and prepaid is offered only for COD-not-ready cases. Order denial and refusal offer review on the existing return flow. All proposals require confirmation.

- POST turns carry request (UUID), thread, version, proposal (opaque proof or null), command (text, change, confirm, stop or help) and text for ordinary messages. No arbitrary shipment or target conversation input. The service checks scope, duplicate identity, ownership and proposal under the existing lock. STOP takes priority over obsolete versions. Browser actions go through Agent.respond. Proposals invalidate on correction. Only accepted ledger-backed resolutions show success.
- Private no-store responses, no referrers, frame restrictions, 32 KiB body, 4,000 characters, shared database limits per minute (300 exchanges overall, 100 reads and 24 normal sends per session). Explicit STOP bypasses the send quota. Invalid input, unauthorized access, conflict, size, throttle and service failures have generic responses. Never log bodies, cookies or URLs with capabilities.
- Names, full shipment IDs, monetary values and unverified order fields are omitted. COD context comes from the failure reason. Prepaid appears as a verified mode only after acceptance. Address proposals and history are visible to the authorized participant. The existing gateway extracts address fields locally and sends only constrained references and vocabulary to the model.

## Interaction and verification

The shell renders persisted outreach, customer, agent, system and operator messages as plain React text, with sequence-based merging and IST timestamps. A visible tab polls about every 2.5 seconds, backing off up to 30 seconds, pausing after five consecutive failures or 600 cycles. Resume manually when paused. Reconnection reads state without auto-resubmitting a write. Hidden tabs skip polling. Polling adds a short visibility delay and database load. The browser never calls TMS.

The language selector changes interface labels in memory. The engine retains language and proposal context. Some status, safety and navigation text remains English. The date picker uses server-supplied IST days through +3 excluding Sunday. Serviceability runs before address review and again at execution. The composer supports Enter, Shift+Enter and IME composition. Native dialogs, labels, focus rings, status announcements and reduced motion support keyboard users. Screen reader, native speaker and physical device reviews remain open.

The demo invokes the compiled HTTP handler and real Agent, PostgreSQL, background queue, confirmations, ledger and timeline. Deterministic decision and TMS transports exist only in scripts/demo.mjs. Their vocabulary is limited. They provide no evidence about live schemas or model quality. Production uses configured services. Evaluator contracts are preserved. For updated smoke prerequisites see [evaluation](evaluation.md). No billable smoke run was authorized.

## Walkthrough questions

1. **Why a fragment?** Only the browser receives the invitation in the URL. It removes it before the exchange.
2. **Can an AWB open chat?** No. The server requires a scoped invitation or valid session.
3. **What survives refresh?** Encrypted messages, state, active proposal and ledger survive in PostgreSQL. Unsaved drafts stay in memory.
4. **Can two tabs confirm twice?** Version and proposal checks, row locks and stable action identity protect the same change.
5. **What happens if TMS times out?** The system retains the uncertain action for reconciliation and withholds success.
6. **How is the calendar constrained?** The server computes IST dates and validates again before dispatch.
7. **Does AI see the address?** The gateway extracts private fields locally. Model input uses field references.
8. **Can a support agent ignore STOP?** Suppression applies to automated and operator messages and schedules durable TMS synchronization.
9. **Does switching to prepaid collect money?** Only shipment mode changes. There is no payment form.
10. **What is simulated?** The external decisions and TMS responses. Database, authorization, workflows and rendered screens run locally.


## Milestone 6 tracked tree

92 tracked files. Generated dependencies, private local data and builds excluded.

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
tests/
  customer/
    chat.spec.ts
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
M	docs/conversations.md
A	docs/customer.md
M	docs/database.md
M	docs/decisions.md
M	docs/project-status.md
M	docs/requirements.md
M	docs/roadmap.md
M	docs/test-report.md
M	docs/traceability-matrix.md
M	next.config.ts
M	package.json
A	playwright.chat.config.ts
A	scripts/demo.mjs
A	scripts/local-db.mjs
A	src/app/api/customer/route.ts
A	src/app/brand.tsx
A	src/app/chat/chat.css
A	src/app/chat/details.tsx
A	src/app/chat/labels.ts
A	src/app/chat/page.tsx
A	src/app/chat/session.ts
A	src/app/delivery.tsx
M	src/app/globals.css
M	src/app/layout.tsx
M	src/app/page.tsx
M	src/lib/ai/agent.ts
M	src/lib/conversations/access.ts
M	src/lib/conversations/service.ts
A	src/lib/customer/http.ts
A	tests/customer/chat.spec.ts
M	tests/e2e/home.spec.ts
M	tests/postgres/agent.test.ts
M	tsconfig.worker.json
```

## Local synthetic screenshots

```text
D:\Inida AI Open Hackathon\private\screenshots\address.png
D:\Inida AI Open Hackathon\private\screenshots\chat-1280.png
D:\Inida AI Open Hackathon\private\screenshots\chat-320.png
D:\Inida AI Open Hackathon\private\screenshots\chat-375.png
D:\Inida AI Open Hackathon\private\screenshots\chat-390.png
D:\Inida AI Open Hackathon\private\screenshots\chat-768.png
D:\Inida AI Open Hackathon\private\screenshots\hindi.png
D:\Inida AI Open Hackathon\private\screenshots\human.png
D:\Inida AI Open Hackathon\private\screenshots\initial.png
D:\Inida AI Open Hackathon\private\screenshots\landing-mobile.png
D:\Inida AI Open Hackathon\private\screenshots\landing.png
D:\Inida AI Open Hackathon\private\screenshots\schedule.png
D:\Inida AI Open Hackathon\private\screenshots\stop.png
D:\Inida AI Open Hackathon\private\screenshots\tamil.png
D:\Inida AI Open Hackathon\private\screenshots\uncertain.png
D:\Inida AI Open Hackathon\private\screenshots\verified.png
```
