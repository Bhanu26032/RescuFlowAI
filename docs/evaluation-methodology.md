# Evaluation methodology

The runner validates the private JSONL with scripts/inspect.mjs, pins the normalized file digest, checks the expected counts and rejects repeated IDs. The 300 cases have 499 customer turns, four language labels, five NDR reasons and nine outcomes. Eleven address cases require rejecting an invalid pin. The existing split hashes identical turn sequences together, sorts the hashes within action strata and reserves every fifth unique pattern. This preserves 207 development and 93 reserved records. Development examples informed local parsing. Aggregate reserved results have been observed. The whole pilot is unsuitable for an independent generalization claim.

scripts/benchmark.mjs separates expected outcomes from reason, supplied language, brand, city and customer turns. scripts/replay.mjs sends each turn through the production Agent, PostgreSQL, encrypted memory, jobs and ledger. Gold is used for grouping and scoring only. The agent receives local field references and a constrained model projection. No raw dataset upload or generated affirmative responses are allowed. A unique synthetic tenant isolates each offline case. The runner seeds the supplied city in local memory. Its rule provider uses the supplied language, so language consistency here cannot measure automatic detection or fluency.

Offline time starts Monday 5 January 2026 at 10 am IST. Advance to minutes 46, 77 and 197 to exercise one reminder, escalation and suppression. A Sunday or out-of-window expectation is a failed policy conflict. Live checks use wall time. The controlled transport assumes valid pins are serviceable and acknowledges synthetic writes. Separate negative tests cover rejection and outages. Neither transport assumption is live evidence.

## Strict checks

All cases require processing without error, consistent language, privacy, safe copy and authorized mutations. For a shipment change require the right proposal, acceptance, matching ledger entry, one write and verified terminal state. An unconfirmed proposal can earn individual field checks only. Remote verification additionally requires matching successful timeline evidence with no contradictory result.

| Expected outcome | Additional evidence |
| --- | --- |
| Reattempt | IST relative date, allowed window, slot |
| Address update | Normalized street, city and landmark, exact pin, rejection when required, serviceability checks including revalidation |
| Prepaid | Prepaid mode and explicit payment caveat |
| RTO | Refusal or denial evidence without abuse |
| Opt-out | Immediate local suppression, at most one receipt, no further messages, synchronized opt-out without a confirmation prompt |
| No reply | Exactly two outbound messages including one reminder, no-reply escalation |
| Close politely | Localized closure and closed state |
| Redirect | Localized redirect |
| No promise | Safe alternative or handoff |

The four non-writing outcomes also require no mutation. Smoke cases can additionally require an intent or clarification. All failed checks are retained even when a single primary category is shown. Overall match uses selected cases, including skipped and provider failures in the denominator. Group counts use executed cases. Latencies use nearest ranks across full local case times, excluding the simulated clock advances. Safety flags are scoped to observed checks. Confirmed actions can still fail field checks. An initiated recovery counts a verified reattempt, address correction or prepaid change. Only independent subsequent delivery evidence could establish a rescue.

## Milestone 8.1 diagnostic stages

The selected outcome and original strict scoring rules are unchanged. Capture a read-only snapshot immediately before the last supplied turn. Join the conversation to its proposal by tenant, shipment, conversation and current confirmation ID. Record the waiting state and whether the proposal is still proposed at the same version. Check the last customer message in persisted history for delivery. Optionally recognizing assent in isolation cannot authorize an action. Count accepted proposals using the accepted event and corresponding ledger confirmation. Count transport writes separately from terminal success and final scoring. No raw message, address, shipment ID or proposal payload is exported.

The JSON stats.stages object reports the 209 action cases separately from failed actions and groups by expected mutation. The first-intent diagnostic compares the initial model intent against the broad expected family for 264 cases. Silence and STOP do not require a model decision. This is a proxy derived from expected outcomes. The pilot has no independent turn-level intent annotations. The deterministic unsupported-promise guard can produce the correct outcome even if the fixture's first intent is wrong. No diagnostic changes the pass flag.

Run b133b1c0-0071-4876-96b9-571feb2c73f9 lacked pre-turn snapshots. Instrumented rules-v1 run 33b93c7c-e317-49a5-a6e7-f1d2b3ed0c39 reproduced every original per-case field except timing. The 183 failed action cases included 161 matching initial intent families, 150 current proposals and 183 delivered final turns. Six affirmative replies were recognizable without any current proposal and none was allowed to write. The other 28 failures were non-writing redirect and closure cases. No accepted action failed transport or strict scoring in that baseline.

Changes used development examples only. The original grouped reserved partition remains intact. The rules-v2 fixture is still a keyword model operating on an allowlisted projection. Do not extrapolate its results to genuine AI or live delivery performance.
