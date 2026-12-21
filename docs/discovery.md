# Dellivery delivery rescue · four-week pilot

## Who loses time and money?

Across 2,000 D2C brands, about 18% of COD shipments fail on the first attempt. A 40-person Gurugram desk works from spreadsheets, calls customers and reaches roughly 35%, often after dispatch has already arranged a return. Each return costs a brand INR 150–200 in freight. This is a retention issue for account owners and a scheduling problem for couriers, who face penalties for duplicate bookings.

Customers need a quick correction in their language. Desk agents need context and immediate control. Operations leaders need outcomes and costs, dispatch needs reliable instructions, and legal needs consent and privacy protections.

## Proposed intervention

Poll the transport management system (TMS) even with webhooks. Start a WhatsApp-style web chat within 30 minutes of failure. Ask about the reported obstacle in English, Hindi, Hinglish or Tamil. Confirm one concrete action, validate it and write it once. Show the desk a shipment timeline, filters, metrics and takeover.

Offer a valid new slot, a serviceable address correction or prepaid conversion through the TMS. Confirm return for persistent refusal or order denial. Close abuse politely. Remind silent customers once and escalate. STOP immediately suppresses contact and triggers TMS opt-out.

Exclude real WhatsApp delivery, custom training, payment collection, pricing concessions and courier routing. Voice is deferred. Prefer deterministic validation over unrestricted model actions, and a durable queue over immediate retries that can double-book.

## Measurement plan

Use unique pilot shipments by first failure week with a consistent follow-up cutoff. Show pending cases and brand mix separately. Confirm the historical RTO denominator before comparing cohorts.

| Measure | Baseline | Four-week goal |
|---|---|---|
| Returns / eligible pilot shipments | 31% | below 24% |
| Delivered on re-attempt / completed re-attempts | unknown | above 70% |
| Median failure to verified disposition | unknown | under two hours |
| Total operating INR / confirmed rescues | unknown | preferably ≤10 |
| First outreach within 30 minutes / eligible failures | unknown | 100% |

Track contacts as distinct shipments with a customer reply and report outreach separately. Resolved means verified disposition, including returns. A scheduled slot, accepted address or prepaid switch only initiates rescue. Count a rescue only with subsequent delivery evidence after intervention. Divide by eligible failed shipments for rescued percentage. Without delivery data report unavailable. Report unresolved age alongside median and disclose cost exclusions.

## Failure modes

Dropped events, stale pagination and ambiguous writes require reconciliation and durable keys. Mask customer details before inference and logging. Route uncertain multilingual dates and unsupported actions to people. Monitor backlog against the outreach deadline and prevent bot replies during takeover. Confirm reminder timing, delivery evidence and staffing with operations before rollout.
