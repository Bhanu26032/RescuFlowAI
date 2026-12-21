# Persistent conversation services

## Milestone 6

[Customer HTTP access](customer.md) exchanges one Accounts invitation for a browser session. The locked receive path compares a conversation version and current proposal proof before ordinary customer turns. Help escalates, change withdraws the proposal and STOP retains priority. Customer messages use the existing encrypted history and sequence numbers.

## What is available

The shared agent serves the gated evaluator and worker. Customer links and operator UI are pending. The ten new tables are defined in [002](../supabase/migrations/002_conversations_jobs.sql). See [worker operation](worker.md) and [database setup](database.md).

## Identity and conversation lifecycle

An open NDR creates one tenant-scoped initialization job. Existing open records are included on upgrade. A conversation is unique per tenant and NDR, never per AWB alone. A subsequent NDR can create a separate thread for the same shipment. Initialization checks current open status, known contact, suppression and active brand. Unknown contacts are held back. Later synchronization can requeue skipped initialization when a contact is known. The timeline links to the shipment through a composite foreign key.

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> AWAITING_REPLY: publication
  NEW --> COLLECTING_DETAILS: inbound
  AWAITING_REPLY --> COLLECTING_DETAILS: reply
  AWAITING_REPLY --> ESCALATED: silence after reminder
  COLLECTING_DETAILS --> AWAITING_CONFIRMATION: propose
  AWAITING_CONFIRMATION --> COLLECTING_DETAILS: revise
  AWAITING_CONFIRMATION --> EXECUTING_ACTION: accept
  EXECUTING_ACTION --> COLLECTING_DETAILS: withdraw before dispatch
  EXECUTING_ACTION --> ACTION_UNCERTAIN: ambiguous
  EXECUTING_ACTION --> RESOLVED: verified write
  ACTION_UNCERTAIN --> RESOLVED: attributable evidence
  EXECUTING_ACTION --> ESCALATED: failed
  ESCALATED --> COLLECTING_DETAILS: release
  COLLECTING_DETAILS --> CLOSED: operator closure
  COLLECTING_DETAILS --> OPTED_OUT: STOP
```

The diagram shows common paths. [policy.ts](../src/lib/conversations/policy.ts) lists every allowed edge. STOP may supersede any state for suppression, including after closure. Resolved, closed and opted-out threads never reopen for messaging. A verified write is a disposition. A later delivered shipment signal is still required to count a rescue.

[records.ts](../src/lib/conversations/records.ts) serializes contact operations with a transaction-scoped PostgreSQL advisory lock and then locks the conversation. Version checks reject stale decisions. Each change appends a versioned conversation event and a sanitized shipment event. Message sequence is allocated while locked. A duplicate sender and request UUID with identical content is a no-op. A different body conflicts. Content and takeover reasons use random-nonce authenticated encryption with purpose-specific context. Authorized history returns ordered plaintext for rendering only. Never log or forward it directly to a model.

## Confirmation and takeover

Use Conversations.propose with a current version and a validated action. It saves the normalized proposal encrypted, with a keyed digest and version. A time-specific phrase applies only to reattempt. Address proposals include the actual corrected fields inside authenticated encrypted chat. The customer acceptance command requires the corresponding scoped customer token and exact current proposal UUID. The agent binds standalone multilingual affirmative phrases to the locked active proposal. Replacing a proposal or submitting new text invalidates the old proposal. Accepted decisions enter the existing ledger and get a durable dispatch job in the same transaction. Repeated acceptance reuses the confirmation. Operator takeover, STOP or a change before the first recorded attempt withdraws queued work. If an attempt has begun, treat it as potentially sent.

Each new attempt checks job ownership, contact, conversation state and version, brand policy, accepted proposal and payload digest. Conversation actions cannot use the standalone ledger resume path. HTTP happens outside transactions. The recorded attempt is the handoff boundary. A transfer after that point cannot retract an in-flight operation. Uncertain outcomes park for review. Assigned staff or supervisors can requestEvidence, which rechecks the TMS timeline without replaying a previously attempted conversation mutation. The desk query exposes action state even after assignment.

Automation and human ownership are independent of state. An active operator may take an unassigned conversation. Supervisors and administrators may assign another active operator in the same tenant. Only the assigned operator can send or close. The owner or a supervisor can release unless terminal or awaiting an action result. Release returns to details collection and does not resurrect cancelled reminders. Assignment reasons are encrypted. The current outbound phrase guard is conservative and incomplete. Agent copy is constrained separately. See [privacy limits](agent.md).

## STOP and policies

Explicit STOP, unsubscribe and selected complete English, Hindi, Hinglish and Tamil phrases are recognized locally after normalization. A sentence like “stop wasting my time” is not an exact opt-out. The interactive agent commits at most one transactional receipt with the initiating STOP. Background and low-level ingestion remain silent. One transaction saves suppression, records STOP, invalidates unsent proposals, cancels incompatible work across the tenant's matching contact and queues the official opt-out. Remote failure cannot undo local suppression. The same lock protects human sends and automated publication. The digest is derived from the normalized contact without persisting the phone number.

The ten pilot names plus Default are seeded idempotently for each worker tenant. They use identical example policies, not client-specific restrictions. Administrators can configure tone, allowed actions, active status, languages and a standard or brief opening style. There is no unrestricted brand prompt. The provider receives a safe projection described in agent.md. Language selection uses detected language, then nullable preference, then English as a provisional common fallback. If disallowed, use the first configured language. Policy never authorizes an unconfirmed change or disables suppression, takeover, schedule or pincode guards.

## Access boundaries

- Accounts.issueCustomer is trusted server provisioning only. It generates a random 256-bit token for one conversation. SHA-256 digests are stored, with a one-hour default and maximum one day. Expiration and revocation are checked in SQL. Never authorize by AWB or conversation UUID. Future delivery should place a short-lived bootstrap secret in a URL fragment, remove it immediately, exchange via a same-origin POST into a Secure, HttpOnly, SameSite session, and revoke the bootstrap. Use no third-party scripts, fonts or analytics, no-referrer and no-store. This exchange has not shipped.
- Accounts.provision runs only with NODE_ENV development or test. From a trusted server script instantiate Accounts with a tenant-bound store and call provision(login, password, role) with privately supplied values. No default account. Passwords require 12–256 characters. Node scrypt uses a 16-byte salt, N=131072, r=8, p=1 and constant-time comparison. Session tokens are random 256-bit values with digest-only storage and an eight-hour lifetime. Login checks active membership. Every protected call rechecks session, membership and role. Before a login route, add transport controls, CSRF protection and login throttling. Provision future judge accounts privately in an isolated demo tenant and revoke after judging.
- Accounts.retainEvaluator checks the presented key against the bound credential fingerprint. The opaque random handle selects one tenant and conversation by digest. Store.evaluator restores a server-only TMS client from AES-256-GCM ciphertext authenticated with tenant-derived key, conversation and reference digest. It rechecks the fingerprint before use. Treat the handle itself as a bearer capability and redact it in future route logs. No raw key goes in URLs, messages, jobs, logs, prompts or API responses. Access expires after 24 hours. Explicit delete is supported. Worker startup and hourly cleanup remove expired rows across tenants. Start requests and scripts/purge.mjs also purge expired credentials. Keep the encryption secret stable across restarts. The exact [evaluator contracts](requirements.md) are implemented and off by default.

See [operator query and timeline rules](hardening.md). No additional public operator route exists.
