# TMS contract and observation log

## Authoritative reference

The participant successfully retrieved the sandbox documentation through their browser. The [official TMS API reference](reference/tms-api-official.md) preserves the supplied operations with the updated base URL. It confirms the base URL, Bearer authentication, endpoint paths, request fields, pagination terminator, request limit, retry guidance, idempotency header, event name and IST scheduling restrictions.

## Verified sandbox reads · 22 December 2026

The replacement origin https://d2fx6o52qv8n2b.cloudfront.net resolved from Node. GET / returned HTTP 200 with all eleven operation markers, Bearer authentication, Retry-After, next_page, Idempotency-Key and the IST scheduling restrictions. The previous DNS incident concerned the retired origin. Only the base URL line of the supplied reference changed.

| Operation | Observed result and sanitized schema |
| --- | --- |
| POST /v1/sandbox/tenants | HTTP 201 once. tenant_id and api_key are strings. Reuse the dedicated key in ignored private storage. Retain the provisioning guard. |
| GET /v1/ndr | HTTP 200. data is an array. page, per_page and total are numbers. next_page is a positive integer or null. Open pages 1, 2 and 40 contained 50 rows each at the standard size. The last page had null next_page. A closed page was empty. A separate two-row check confirmed disjoint IDs on consecutive pages. |
| GET /v1/ndr?awb=… | HTTP 200 with one matching NDR, string status and null next_page. Also verified with status=open. |
| GET /v1/shipments/{awb} | HTTP 200. Matching string awb, brand, status and payment_mode, numeric cod_amount, address object, null next_attempt in this sample, boolean opted_out and array timeline. |
| Shipment timeline | One event had string at, event and detail. at parsed as an offset timestamp. Only at and event leave the history decoder. No idempotency proof was observed. |
| GET /v1/pincodes/{pincode} | HTTP 200. Matching string pincode and boolean valid and serviceable, both true in this sample. A mismatched echo fails closed. Both flags must be true for serviceability. |

Sample NDRs included string ndr_id, awb, brand, reason_code, courier_remark, attempted_at and payment_mode, numeric attempt_no and cod_amount, customer and address objects, and an items array. Customer included string name and phone and a nullable language preference. The adapter retains only required fields. The outer data array is distinct from a shipment's product items. The client normalizes decoded pages to the existing internal items list. Metadata is checked when present. The live sample is evidence of observed types only.

The authenticated diagnostics now use the same TMS client and PostgreSQL rate budget as the worker. Run them from a configured operational checkout with its prepared database. A read-only probe can retry transient GET failures with existing backoff and quota handling. Creation retains its one-attempt guard. The prior 201 provisioning evidence establishes creation. The attempt marker stores a request identifier and time, not the returned tenant identifier.

### Unverified operations

Creation of a synthetic NDR, shipment mutations and webhook registration were outside this read-only verification. Their existing response validators remain provisional. A successful write receipt currently requires success true and an optional reference. HTTP 202 remains inconclusive. The previous per-key timeline proof shape is retained only as a separate reconciliation path. A timestamp, event or detail cannot prove that a particular logical write succeeded. Live retention of idempotency keys, retry behavior under faults, webhook delivery and downstream delivery outcomes still require separate verification.


## Implementation summary

### Hosted official sandbox preflight

The native runtime uses the official origin and the existing sandbox credential. The hosted private Lambda successfully authenticated to that same sandbox and verified a fresh synthetic NDR. The sandbox assigned the contact used by the prior STOP check, so the private invocation returned HTTP 409 before creating a hosted conversation or sending a shipment action. An official completion requires a fresh synthetic contact that passes suppression checks. Public judges use the simulated path.

The participant’s updated sandbox URL is https://d2fx6o52qv8n2b.cloudfront.net with docs at /. Use Bearer authentication after POST /v1/sandbox/tenants with `{"name":"rescueflow-ai"}`. Keep keys server-side. Prefix the following paths with /v1.

| Method and path | Input |
|---|---|
| GET /ndr | status=open or closed, page=1, per_page=50, or awb query |
| GET /shipments/{awb} | tenant shipment |
| GET /pincodes/{pincode} | verify before address change |
| POST /shipments/{awb}/reattempt | date YYYY-MM-DD, slot morning/afternoon/evening, note |
| POST /shipments/{awb}/address | line1, landmark, city, pincode |
| POST /shipments/{awb}/payment-mode | mode prepaid, TMS sends link |
| POST /shipments/{awb}/rto | reason |
| POST /shipments/{awb}/opt-out | {} |
| POST /webhooks | url |
| POST /sandbox/ndr | reason_code, language, customer_name |

30 requests/min/key. Honor 429 Retry-After. Retry transient 5xx and lost responses with exponential backoff and jitter. Persist Idempotency-Key before each applicable write and reuse for identical logical retries. Keep polling even with webhooks.

## Historical observations on the retired origin · 21 December 2026

GET / via curl failed DNS resolution (exit 6) inside and outside sandbox. Resolve-DnsName returned CloudFront authority information without a host address. No HTTP status, headers, response schemas or pagination observed. The local pilot README and supplied contract were available. Live documentation was inaccessible. No tenant POST, key storage, NDR or shipment fetch, or mutation.

## Historical Milestone 2 recheck

Milestone 2 recheck on 21 December 2026 used one curl GET / and Resolve-DnsName for the exact host. curl again exited 6 and the A lookup returned no usable address. No HTTP status or live schema was observed. No OS networking changes, tenant, NDR creation, pincode calls or writes. When reachable, verify writes only on newly created synthetic sandbox AWBs. Keep bootstrap and administrative idempotency UUIDs durable in the trusted caller. Tenant creation makes only one attempt.

### Local constraints

IDs allow letters, digits, underscore and hyphen up to 128 characters. Contact normalization assumes an Indian mobile number with optional country prefix. Unsupported shapes fail closed. Pages advance strictly up to 10,000 with at most 50 rows. Repeated NDR IDs are filtered. A webhook hint provisionally contains type ndr.created, awb and ndr_id. Re-fetch via trusted AWB lookup before ingestion. Verify signing, freshness, replay identity and status before registering any real URL. No public handler exists.

### Retry policy

The server uses Bearer authentication except for bootstrap. Redirects are forbidden. Normal calls have four attempts at most, 8 seconds per fetch and a 30-second deadline across waits. Network errors, timeouts, 408, 429 and all HTTP 500–599 responses qualify. Tenant creation remains single-attempt to avoid creating another tenant after an ambiguous response. Delays begin at 250 ms, double per retry and add up to one base delay of random jitter. Retry-After accepts integer seconds and GMT HTTP dates. A 429 pauses the credential in PostgreSQL even when the delay exceeds the current deadline. Each reservation is spaced at 2.5 seconds by default, configurable from 1 to 29 per minute. No retry on ordinary 4xx, invalid JSON or unsupported schemas. Malformed write responses require reconciliation. No fixture fallback exists.

### Remaining live checks

Reuse the existing isolated tenant. Any future write checks require separate authorization and new synthetic shipments. Never use existing customer shipments.

## Milestone 5 recheck

The participant reconfirmed the same eleven operations. One ordinary curl GET of the official root failed DNS resolution again with exit 6 and no HTTP response. No credential was available. No alternate host or mutation was used. Response parsing and idempotency retention remain unverified. Contradictory same-key action, failure or reference evidence now leaves the ledger uncertain. No undocumented response fields were added.

### Historical connectivity follow-up on the retired origin

The participant can load the official documentation in their regular browser. In this runtime Windows returned HostNotFound and Node 24.12.0 returned ENOTFOUND. Direct A and AAAA queries using configured resolvers each returned ENODATA. A clean Edge session reported ERR_NAME_NOT_RESOLVED. No authenticated HTTP result is available. See [read-only diagnostics](external-verification.md).

The reported Windows terminal timeout and these no-data responses are separate observations. No explicit Windows user proxy or PAC URL was configured and Node had no HTTPS proxy environment variable. The browser could have different DNS preferences or cached state. Its exact path remains unknown. No DNS setting, resolver, IP mapping, certificate validation or official URL was changed. No creation request was sent.

## 9C outcome synchronization

When polling is authorized, jobs/handlers.ts invokes jobs/outcomes.ts reconcileOne after an open feed page. Only recent successful non-opt-out actions are eligible, beginning after five minutes and ending at 28 days. The tenant advisory lock serializes a committed outcome_check claim. Cap at one check per tenant per minute with per-action backoff from 15 minutes to 16 hours. The normal shared TMS key budget also applies. A crash leaves the claim visible for a later retry. Unknown responses and read failures leave separate timeline evidence. A later successful action takes precedence. An injected test decoder validates downstream storage and analytics under controlled conditions.

No official terminal status mapping has been established. officialOutcome therefore returns no physical proof. This prevents interpreting a receipt, closed NDR or ordinary timeline text as delivery or return. Require authenticated samples with authoritative completion times before implementing the production mapping. Ordinary web requests do not run this sweep.

## 9D official synthetic evidence

Payment follow-up. A scoped POST response with the same AWB and `PREPAID_PENDING` is evidence of a mode switch with payment pending. The URL is stripped at the schema boundary and is never needed to recognize the receipt. The pilot assigns link delivery to TMS. The same pending value on a later read-only shipment GET is stored as a payment observation for the successful ledger action. Ordinary GET evidence does not resolve an uncertain write by itself. The supplied API reference and sandbox evidence do not establish a verified payment signal or a collection endpoint.

The existing private credential passed the HTTPS documentation check (200, eleven markers), NDR authentication, two open pages, scoped lookup, shipment and timeline reads and pincode checks (200). Some 500s recovered. The sandbox accepted six synthetic NDR creations (201), including a single distinct-name contact separation check. No new tenant. No seeded shipment was changed. The lab ran the actual evaluator service behind a loopback HTTP wrapper with ENABLE_EVAL_API=true, the local provider, rf_eval, actual TMS and a scope guard. The wrapper is separate from Next hosting.

Operation | Actual evidence | Boundary
---|---|---
Reattempt | First 200 deliberately discarded. Second 200 with the same persisted key. One additional REATTEMPT_SCHEDULED entry and next_attempt containing date and slot | The morning proposal was corrected to evening before confirmation. The old adapter kept the action uncertain.
Payment mode | 200 with payment_mode PREPAID_PENDING, a payment_link string and PAYMENT_LINK_SENT | No payment confirmation. Do not retain or display the link.
RTO | 200 with status and event RTO_CONFIRMED immediately after confirmation | Evidence of the carrier accepting the RTO decision. Physical arrival cannot be inferred.
Opt-out | 200 with opted_out true and one CUSTOMER_OPTED_OUT event despite repeated same-key calls | The old adapter exhausted six attempts and the HTTP turn returned 503. A new process resumed the same durable job using the corrected receipt, received 200, finished SUCCEEDED and added zero events.
Address | Conversation creation 409, zero writes | The five initial synthetic shipments shared a contact. The STOP already applied. The differently named sixth record shared it too. Do not bypass suppression. The strict address echo check is provisional.
Serviceability | Both serviceable and unserviceable 200 responses. Invalid format rejected locally | The corrected address sequence was verified with controlled dependencies only.

The common write response carried awb, status, next_attempt, address, payment_mode, payment_link and opted_out. The old success flag assumption was removed for shipment operations. The normalized receipt strips unrelated fields. Tests now generate observed-style response projections outside production. A returned snapshot from a scoped command is distinct from a later GET. History items with at, event and detail have no key proof. Do not retry a stopped contact to repair old records. The first three unverified ledger outcomes are preserved. No genuine physical delivery or physical return evidence was available. Keep officialOutcome conservative.

scripts/sandbox-lab.mjs is a write-capable lab requiring explicit operation and --synthetic-only. It uses existing ignored configuration, journals the creation identity, restricts shipment writes, and refuses an already started case. An address test requires LAB_SERVICEABLE_PIN or the private checked code. Never reset lab journals to bypass suppression. Further verification requires organizer-provided distinct synthetic contacts.
