# Requirements register

## Milestone 7

The operations console, customer chat and business metrics are implemented locally. [Desk definitions](operations.md) distinguish outreach, replies, verified write-back and downstream delivery. Both original evaluator contracts remain independent of operator sessions.

## Milestone 6

Customer access now uses [private chat](customer.md) for reason-specific assistance, review, confirmation, support and STOP. The evaluator endpoints, request bodies and success responses remain unchanged. Live TMS and provider evidence remain open.

The supplied Round 2 brief, local pilot README, client brief and kickoff transcript govern this project. See [traceability](traceability-matrix.md) for individual obligations, [discovery](discovery.md) for measurement and [TMS contract](tms-contract.md) for all paths and payload fields. Cover every reason in [dataset analysis](dataset-analysis.md).

## Evaluator interface to preserve (implemented locally)

Development milestone 5 preserves these exact bodies and adds [request limits and evidence review](hardening.md). Development milestone 4 adds the shared agent and gated HTTP handlers. Genuine multilingual and TMS acceptance remain open. A successful ledger disposition never counts as a delivery by itself.

The evaluator foundation can encrypt the supplied key against its tenant and conversation and recover it through an expiring opaque reference after restart. The message handler must use only the conversation bound to that reference, redact the handle in request logging and wait for applicable TMS completion. It must not fall back to a project credential.

Enable only when ENABLE_EVAL_API=true. Both routes return 404 when disabled. See [agent configuration](agent.md).

```http
POST /api/eval/conversations
{"awb":"...","tms_api_key":"..."}

{"conversation_id":"...","messages":[{"text":"..."}]}

POST /api/eval/conversations/{id}/messages
{"text":"..."}

{"messages":[{"text":"..."}]}
```

Fetch the AWB's NDR with the provided key only. Bind the conversation to that isolated credential. Never echo, log or send it to AI. Both handlers must use the customer chat engine. Complete required TMS writes before the completed response.

## Judging

Discovery 10, TMS 15, agent 20, write-back 15, console 15, safety 10, engineering 15. Up to 30 bonus, project capped at 100. Final weight is half project and half AI walkthrough. No predicted score.

## Evaluation acceptance addendum

The [methodology](evaluation-methodology.md) defines controlled regression, genuine inference with simulated shipment transport and an authorized five-case live check. Evaluate all 300 records with no substituted confirmations. Require actual measured usage and separate downstream delivery evidence for economic claims. Preserve the two flag-gated evaluator routes above. Assess outbound calling separately. See [external verification](external-verification.md).
