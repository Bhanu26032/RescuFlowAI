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

Confirm active hostname. Read live docs, create one tenant once, save key directly in ignored .env.local without console output. Read one open page and one matching shipment. Record only status, field types and pagination keys. Check tenant response field name, empty pages, stable IDs, webhooks' authenticity, deduplication lifetime, timezone, terminal delivery signals and reconciliation after timeout. No shipment writes during foundation checks.
