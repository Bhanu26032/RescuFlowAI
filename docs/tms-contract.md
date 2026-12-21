# TMS contract and observation log

## Supplied contract

Pilot README and participant specification point to https://d1koyi9gmfyw6w.cloudfront.net with docs at /. Use Bearer authentication after POST /v1/sandbox/tenants with `{"name":"rescueflow-ai"}`. Keep keys server-side. Prefix the following paths with /v1.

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

## Observed 21 December 2026

GET / via curl failed DNS resolution (exit 6) inside and outside sandbox. Resolve-DnsName returned CloudFront authority information without a host address. No HTTP status, headers, response schemas or pagination observed. The local pilot README and supplied contract were available. Live documentation was inaccessible. No tenant POST, key storage, NDR or shipment fetch, or mutation.

## Verification still needed

Milestone 2 recheck on 21 December 2026 used one curl GET / and Resolve-DnsName for the exact host. curl again exited 6 and the A lookup returned no usable address. No HTTP status or live schema was observed. No OS networking changes, tenant, NDR creation, pincode calls or writes. When reachable, verify writes only on newly created synthetic sandbox AWBs. Keep bootstrap and administrative idempotency UUIDs durable in the trusted caller. Tenant creation makes only one attempt.

### Provisional adapter assumptions

src/lib/tms/schemas.ts groups response types, request validation and error codes. client.ts groups fixed-host transport, rate reservation, retries, pagination and pincode lookup. actions.ts owns dispatch and evidence checks. db/store.ts owns SQL, shared limits, polling and webhook hints.

| Operation | Minimum provisional JSON |
|---|---|
| Tenant | api_key string |
| Page and AWB lookup | items array and next_page positive integer or null. AWB lookup expects a single terminal page |
| NDR and sandbox creation | ndr_id, awb, reason_code from the five pilot values, optional customer with phone |
| Shipment | awb and optional timeline array with idempotency_key UUID, action, success boolean and optional reference |
| Serviceability | serviceable boolean |
| Writes and registration | success true, optional reference. HTTP 202 is inconclusive |

IDs allow letters, digits, underscore and hyphen up to 128 characters. Contact normalization assumes an Indian mobile number with optional country prefix. Unsupported shapes fail closed. Pages advance strictly up to 10,000 with at most 50 rows. Repeated NDR IDs are filtered. A webhook hint provisionally contains type ndr.created, awb and ndr_id. Re-fetch via trusted AWB lookup before ingestion. Verify signing, freshness, replay identity and status before registering any real URL. No public handler exists.

### Retry policy

The server uses Bearer authentication except for bootstrap. Redirects are forbidden. Each call has four attempts at most, 8 seconds per fetch and a 30-second deadline across waits. Network errors, timeouts, 408, 429, 500, 502, 503 and 504 qualify. Delays begin at 250 ms, double per retry and add up to one base delay of random jitter. Retry-After accepts integer seconds and GMT HTTP dates. A 429 pauses the credential in PostgreSQL even when the delay exceeds the current deadline. Each reservation is spaced at 2.5 seconds by default, configurable from 1 to 29 per minute. No retry on ordinary 4xx, invalid JSON or unsupported schemas. Malformed write responses require reconciliation. No fixture fallback exists.

Confirm active hostname. Read live docs, create one tenant once, save key directly in ignored .env.local without console output. Read one open page and one matching shipment. Record only status, field types and pagination keys. Check tenant response field name, empty pages, stable IDs, webhooks' authenticity, deduplication lifetime, timezone, terminal delivery signals and reconciliation after timeout. No shipment writes during foundation checks.
