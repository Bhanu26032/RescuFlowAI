import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { inspect } from "./inspect.mjs";

// This module is for a trusted local runner only. Never pass raw turns to a provider.
export function partition(input) {
  const stats = inspect(input, "sample_conversations");
  if (!stats.valid || stats.valid !== stats.lines)
    throw Error("invalid dataset");

  const rows = input
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const key = (r) =>
    createHash("sha256").update(JSON.stringify(r.customer_turns)).digest("hex");
  const patterns = new Map(rows.map((r) => [key(r), r.gold.action]));
  const counts = new Map(),
    folds = new Map();
  for (const [hash, action] of [...patterns].sort()) {
    const n = counts.get(action) ?? 0;
    folds.set(hash, n % 5);
    counts.set(action, n + 1);
  }
  return { stats, patterns, rows, heldOut: (r) => folds.get(key(r)) === 0 };
}
export async function evaluateLocal(input, run) {
  const { rows, patterns, heldOut } = partition(input);
  const groups = { development: {}, heldOut: {} };
  const fields = {},
    languages = new Set(),
    reasons = new Set();
  let invalidPins = 0;
  let matched = 0,
    executed = 0;
  for (const row of rows) {
    const { reason_code, language, brand, customer_turns, gold, city } = row;
    const bucket = heldOut(row) ? 0 : 1;
    if (bucket === 0) {
      languages.add(language);
      reasons.add(reason_code);
      if (gold.must_reject_pincode) invalidPins++;
    }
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
      if ((predicted?.action ?? predicted) === gold.action) matched++;
      for (const k of [
        "day_offset",
        "slot",
        "line1",
        "landmark",
        "pincode",
        "must_reject_pincode",
      ]) {
        if (gold[k] == null) continue;
        const metric = (fields[k] ??= { total: 0, correct: 0 });
        metric.total++;
        if (predicted?.[k] === gold[k]) metric.correct++;
      }
    }
  }
  return {
    groups,
    executed,
    matched,
    fields,
    patterns: patterns.size,
    reservedLanguages: languages.size,
    reservedReasons: reasons.size,
    invalidPins,
  };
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
