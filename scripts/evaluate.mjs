import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { inspect } from "./inspect.mjs";

// This module is for a trusted local runner only. Never pass raw turns to a provider.
export async function evaluateLocal(input, run) {
  const stats = inspect(input, "sample_conversations");
  if (!stats.valid || stats.valid !== stats.lines)
    throw Error("invalid dataset");
  const groups = { development: {}, heldOut: {} };
  let matched = 0,
    executed = 0;
  for (const line of input.trim().split("\n")) {
    const { reason_code, language, brand, customer_turns, gold, city } =
      JSON.parse(line);
    const bucket =
      createHash("sha256").update(JSON.stringify(customer_turns)).digest()[0] %
      5;
    const group = bucket === 0 ? groups.heldOut : groups.development;
    group[gold.action] = (group[gold.action] ?? 0) + 1;
    if (run) {
      const predicted = await run({
        reason_code,
        language,
        brand,
        customer_turns,
        city,
      });
      executed++;
      if (predicted === gold.action) matched++;
    }
  }
  return { groups, executed, matched };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const rows = readFileSync("pilot/sample_conversations.jsonl", "utf8");
  const { explicitStop } = await import("../dist/conversations/policy.js");
  const results = await evaluateLocal(rows);
  let hits = 0,
    other = 0;
  for (const line of rows.trim().split("\n")) {
    const r = JSON.parse(line);
    if (r.customer_turns.some(explicitStop)) {
      if (r.gold.action === "opt_out") hits++;
      else other++;
    }
  }
  console.log({ ...results, explicitOptOutMatches: hits, otherMatches: other });
}
