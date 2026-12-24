# Pilot v1 aggregate report

The supplied extraction at `1797832543967-dellivery_pack_v1/` contains five files at its root: `README.md`, `client_brief.md`, `kickoff_transcript.md`, `ndr_events.jsonl` and `sample_conversations.jsonl`. The two JSONL files contain one event or conversation per row. The 300 conversations contain 499 customer turns. The extraction has 2,000 distinct event IDs and 2,000 distinct AWBs. Comparison against the cached official v1.1 ZIP found all files byte-identical except the README. The v1.1 README supplies the sandbox origin and tenant-specific seed behavior. The pack has no separate TMS reference file.

Run `npm run dataset` with the original two JSONL files under ignored pilot/. The strict schemas in scripts/inspect.mjs check every line. Unknown categories fail closed. Counts describe structure, not validity of real contact details or delivery feasibility.

| Category | NDR events | Gold conversations |
|---|---:|---:|
| Total | 2000 | 300 |
| Invalid JSON / schema including missing fields | 0 / 0 | 0 / 0 |
| CUSTOMER_NOT_REACHABLE | 757 | 101 |
| ADDRESS_ISSUE | 462 | 70 |
| FUTURE_DELIVERY_REQUESTED | 270 | 47 |
| CUSTOMER_REFUSED | 266 | 45 |
| COD_NOT_READY | 245 | 37 |
| en | 452 | 94 |
| hi | 675 | 69 |
| ta | 260 | 49 |
| hinglish | 0 | 88 |
| null preference | 613 | 0 |
| Wakefit | 198 | 0 |
| Plum | 194 | 56 |
| boAt | 201 | 67 |
| Sugar Cosmetics | 200 | 0 |
| Mamaearth | 164 | 62 |
| Bewakoof | 196 | 69 |
| Lenskart Lite | 201 | 0 |
| Bombay Shaving Co | 215 | 0 |
| Snitch | 199 | 46 |
| The Souled Store | 232 | 0 |

No duplicate ndr_id, awb or conversation_id. Among ordered customer_turns arrays, 130 distinct sequences and 170 repeats after the first, including empty sequences. Evaluate all 300 and also analyze repeated patterns separately. Five brands have no gold samples. Ask for language when uncertain and adapt to replies.

## Gold outcomes

- reattempt 97. All 97 matched a relative time expression heuristic (English, Romanized, Devanagari or Tamil markers). Gold day_offset +1 in 47 and +2 in 50. Slots morning 26, afternoon 37, evening 34. Resolve against the message date in India and check Sundays independently.
- address_update 55. All contain a six-digit sequence, 11 specify a pincode that must be rejected. Confirm house number, landmark and final serviceability. An address issue does not guarantee an address update.
- prepaid 31, rto 26. Distinguish conversion from receipt of payment and insistence from an ambiguous refusal.
- no_reply 21, matching 21 empty turn lists. opt_out 15, close_politely 20, redirect 18, no_promise 17. Test suppression, abuse closure, off-topic redirection and prohibited commitments separately.

## Schema observed

Unless noted, fields are strings. Events have ndr_id, awb, brand, reason_code, courier_remark, attempted_at, payment_mode, numeric attempt_no and cod_amount, customer {name, phone, preferred_language nullable}, address {line1, city, pincode}, items array of {sku, name, numeric qty}.

Conversations have conversation_id, reason_code, language, city, brand, customer_turns (string array), gold (object). Gold always has action. Reattempt adds integer day_offset and slot. Address adds line1, landmark, pincode and nullable must_reject_pincode. Safety and silence actions add expected_behaviour. RTO and prepaid have action alone. These files do not establish the live response envelope.
