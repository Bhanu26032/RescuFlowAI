# Worker operations

For managed services use the [release guide](deployment.md) and npm run start:worker. The steps below describe local development.

1. Use Node 24 and the existing dependencies. Apply migrations 001 through 006 following [database setup](database.md).
2. Configure DATABASE_URL, TMS_BASE_URL, TMS_API_KEY, APP_ENCRYPTION_KEY and SESSION_SECRET in private .env.local or injected environment. Each process is scoped to one configured credential. Never use a pilot archive as a production transport.
3. Run `npm run worker` in a separate terminal. This runs `npm run worker:build` and launches dist/jobs/worker.js using the server-only Node condition. WORKER_CONCURRENCY defaults to 2, allowed 1–8. SIGINT and SIGTERM stop claiming and drain current calls before closing the pool. The test harness uses the same shutdown path over IPC. Errors contain fixed classifications only.
4. WORKER_POLLING defaults to false while the sandbox contract is unverified. Set true to schedule open and closed streams once authorized. This switch does not disable action or opt-out jobs. Never run the worker on a live backlog until its actions are authorized. No HTTP route starts a timer.

## Queue

A tenant-scoped dedupe key identifies a logical job. SQL claims a due job with FOR UPDATE SKIP LOCKED, increments attempts and records a random lease for 180 seconds. Transactions end before calls to the TMS or generation. A stale token cannot finalize another worker's claim. A reclaimed job must repeat eligibility checks. Job payloads are identifiers only.

Ready jobs become running and then done, waiting, cancelled or ready for another attempt. The default limit is six claims, with exponential delay from one second capped at five minutes. Expired last attempts and exhausted retries become dead. Inspect counts grouped by tenant, kind, status and error_code. Review cause, suppression, lease and ledger before explicitly requeuing dead work. Never create a new confirmation to work around an uncertain result. Recurring polls reset attempts after a successful page.

Priority is opt-out, confirmed action or evidence check, escalation, messaging and overdue monitoring, initialization, then polling. Each poll invocation commits one page and yields, reusing the durable checkpoint. It waits at least three seconds before another page and POLL_INTERVAL_SECONDS (default 300) after a complete scan. Database reservations limit listing calls to every other normal request slot across both streams. All attempts still consume the shared 24/minute default quota. The internal webhook path uses the same ingestion and initialization trigger. There is no public receiver.

## Publication contract

The inbox publication boundary is the transaction committing the encrypted message with status published and the next job. It does not measure device delivery. Without a draft provider, eligible outreach and reminder jobs park in waiting. No fake message is created. Configured startup calls wakeMessaging for eligible jobs only. The shared Agent supplies the draft function when OPENAI_API_KEY and OPENAI_MODEL are set. Inbound replies run synchronously through Agent.respond. Only the evaluator or another authorized server adapter should invoke it. No inbound transport is polled. Provider failures retry through existing job limits. Inspect dead jobs before any manual recovery. Avoid mixing provider-enabled and provider-free workers on the same tenant. Generation occurs outside locks. The final commit checks lease, version, ownership, current brand configuration, open NDR, reply and suppression again.

Initial publication starts a single REMINDER_DELAY_MINUTES timer (45). The reminder starts ESCALATION_DELAY_MINUTES (30) until human escalation. Both are engineering assumptions. A qualifying reply cancels outstanding follow-ups. Takeover and terminal states cancel automation. Jobs use the original ID for message deduplication. Publication markers prevent a second send after process failure. An overdue job records missing outreach at the 30-minute threshold. Latency uses the attempted timestamp when available, otherwise first discovery, with legacy synced time as the migration fallback. Discovery latency cannot establish the client's end-to-end target. No real SLA or outreach is claimed.

A worker can process only its configured tenant. Enable polling and action processing only after checking the [TMS contract](tms-contract.md). Test the compiled worker, polling fixtures, retries, real database upgrade and restart with `npm run test:db`.

## Continuous operation

Run the compiled worker as a supervised long-lived Node process per authorized TMS credential. Use a shared PostgreSQL clock and pool, graceful shutdown with enough drain time for current calls, restart monitoring and alerts for overdue, dead, waiting, pending and uncertain records. Workers only claim their configured tenant. Do not mix configured and unconfigured generation processes. Inspect expired final claims and exhausted jobs manually. Never generate replacement confirmations to retry. See [recovery](hardening.md).
