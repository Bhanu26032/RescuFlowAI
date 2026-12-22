Base URL:\
[https://d2fx6o52qv8n2b.cloudfront.net](https://d2fx6o52qv8n2b.cloudfront.net)



Dellivery TMS API (sandbox)



Auth: Authorization: Bearer \<key>.



Get a key:\
POST /v1/sandbox/tenants {"name"}.



Limits: 30 requests per minute per key (429 + Retry-After). The service is flaky; retry 5xx.



GET /v1/ndr?status=open|closed&page=1&per_page=50\
NDR events, paginated (next_page null at the end); ?awb= for one.



GET /v1/shipments/{awb}\
Shipment, status and timeline.



POST /v1/shipments/{awb}/reattempt\
{"date":"YYYY-MM-DD","slot":"morning|afternoon|evening","note"}



POST /v1/shipments/{awb}/address\
{"line1","landmark","city","pincode"}



POST /v1/shipments/{awb}/payment-mode\
{"mode":"prepaid"}



POST /v1/shipments/{awb}/rto\
{"reason"}



POST /v1/shipments/{awb}/opt-out\
{}



GET /v1/pincodes/{pincode}\
Serviceability.



POST /v1/webhooks\
{"url"}\
Receive ndr.created events.



POST /v1/sandbox/ndr\
{"reason_code","language","customer_name"}\
Create a fresh NDR for testing.



Writes accept an Idempotency-Key header.



Re-attempt dates: today to 3 days ahead (IST), not Sunday.
