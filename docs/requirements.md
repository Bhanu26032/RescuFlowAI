# Requirements register

The supplied Round 2 brief, local pilot README, client brief and kickoff transcript govern this project. See [traceability](traceability-matrix.md) for individual obligations, [discovery](discovery.md) for measurement and [TMS contract](tms-contract.md) for all paths and payload fields. Cover every reason in [dataset analysis](dataset-analysis.md).

## Evaluator interface to preserve (pending)

Enable only when ENABLE_EVAL_API=true. No routes are installed today.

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
