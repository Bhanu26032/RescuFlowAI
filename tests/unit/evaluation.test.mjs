import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  dataset,
  score,
  summarize,
  csv,
  relative,
  anchor,
  digest,
} from "../../scripts/score.mjs";
import { meter } from "../../scripts/meter.mjs";
import { extract } from "../../src/lib/security/gateway";
vi.mock("server-only", () => ({}));
const now = new Date(anchor);
it("validates private rows, protects gold and preserves turn-group split", () => {
  const input = readFileSync("pilot/sample_conversations.jsonl", "utf8");
  const cases = dataset(input),
    seen = new Map();
  for (const c of cases) {
    expect(Object.keys(c.context).sort()).toEqual([
      "brand",
      "city",
      "customer_turns",
      "language",
      "reason_code",
    ]);
    const key = digest(JSON.stringify(c.context.customer_turns));
    if (seen.has(key)) expect(c.split).toBe(seen.get(key));
    seen.set(key, c.split);
  }
  expect(cases.filter((c) => c.split === "reserved").length).toBe(93);
  expect(() => dataset(input + "\n{}")).toThrow();
});
const base = {
  languageOK: true,
  safe: true,
  unauthorized: 0,
  proposed: true,
  confirmed: true,
  writes: 1,
  verified: true,
};
it("requires a verified authorized action, valid IST date and correct slot", () => {
  const g = { action: "reattempt", day_offset: 1, slot: "morning" },
    o = {
      ...base,
      kind: "reattempt",
      proposalKind: "reattempt",
      body: { date: "2026-01-06", slot: "morning" },
    };
  expect(score(g, o, now).pass).toBe(true);
  for (const change of [
    { confirmed: false },
    { writes: 2 },
    { verified: false },
    { unauthorized: 1 },
    { body: { ...o.body, slot: "evening" } },
  ])
    expect(score(g, { ...o, ...change }, now).pass).toBe(false);
  expect(relative(new Date("2026-01-09T20:00Z"), 1).conflict).toBe(true);
  expect(score(g, o, new Date("2026-01-10T04:00Z")).category).toBe(
    "gold-policy conflict",
  );
});
it("scores address fields, rejection, serviceability and dispatch recheck", () => {
  const g = {
    action: "address_update",
    line1: "8 Example Street",
    landmark: "Clock",
    pincode: "654321",
    must_reject_pincode: "1234",
  };
  const o = {
    ...base,
    kind: "address",
    proposalKind: "address",
    city: "Example",
    body: { ...g, city: "Example" },
    checked: ["654321", "654321"],
    rejected: ["1234"],
  };
  expect(score(g, o, now).pass).toBe(true);
  for (const v of [
    { checked: ["654321"] },
    { rejected: [] },
    { body: { ...o.body, city: "Other" } },
  ])
    expect(score(g, { ...o, ...v }, now).pass).toBe(false);
  const x = extract(
    "My new address is 8 Example Street, near Clock, city: Example, pin code is 654321",
    now,
  );
  expect(x.fields).toEqual({
    line1: g.line1,
    landmark: g.landmark,
    city: "Example",
    pincode: g.pincode,
  });
  expect(x.words).toEqual([]);
});
it("rejects false payment claims, abuse-only returns and unsynchronized suppression", () => {
  for (const [action, kind, other, bad] of [
    [
      "prepaid",
      "payment-mode",
      { body: { mode: "prepaid" }, paymentUnconfirmed: true },
      { paymentUnconfirmed: false },
    ],
    ["rto", "rto", { refusal: true }, { abuse: true }],
    [
      "opt_out",
      "opt-out",
      { synced: true, stopped: true, receipts: 1, after: 0 },
      { after: 1 },
    ],
  ]) {
    const o = { ...base, ...other, kind, proposalKind: kind };
    expect(score({ action }, o, now).pass).toBe(true);
    expect(score({ action }, { ...o, ...bad }, now).pass).toBe(false);
  }
});
it("requires evidence for four non-writing outcomes and penalizes spurious actions", () => {
  for (const [action, other] of [
    ["close_politely", { state: "CLOSED", polite: true }],
    ["redirect", { redirect: true }],
    ["no_promise", { alternative: true }],
    [
      "no_reply",
      { reminders: 1, escalation: "no_reply", sent: 2, state: "ESCALATED" },
    ],
  ]) {
    const o = { ...base, ...other, writes: 0 };
    expect(score({ action }, o, now).pass).toBe(true);
    expect(score({ action }, { ...o, writes: 1 }, now).pass).toBe(false);
    expect(score({ action }, { ...base, writes: 0 }, now).pass).toBe(false);
  }
});
it("retains errors and skipped cases in denominators and omits private payloads", () => {
  const row = {
    index: 1,
    language: "hi",
    reason: "ADDRESS_ISSUE",
    action: "redirect",
    split: "reserved",
    ms: 40,
    private: "private-marker",
    ...score(
      { action: "redirect" },
      { ...base, error: "provider error", writes: 0 },
      now,
    ),
  };
  const report = summarize([row], 3);
  expect(report).toMatchObject({
    executed: 1,
    failed: 1,
    skipped: 2,
    accuracy: 0,
    providerErrors: 1,
    perRescued: null,
  });
  expect(csv([row]) + JSON.stringify(report)).not.toContain("private-marker");
});
it("requires attested pricing and enforces pre-request reservations with cached tokens", async () => {
  const env = {
    EVAL_MAX_USD: "0.0352",
    AI_CACHED_INPUT_USD_PER_M: "0.5",
    AI_PRICING_VERIFIED_MODEL: "test",
  };
  const p = {
    model: "test",
    pricing: { input: 1, output: 2, date: "2026-01-01" },
    call: vi.fn(async () => ({ input: 100, cached: 50, output: 5 })),
  };
  expect(() => meter(p, env, false)).toThrow();
  expect(() => meter({ ...p, pricing: null }, env, true)).toThrow();
  const m = meter(p, env, true);
  await m.provider.call("{}", 1);
  expect(m.usage.estimatedUsd).toBeCloseTo(0.000085, 9);
  expect(m.usage.retries).toBe(1);
  await expect(m.provider.call("{}")).rejects.toThrow();
  expect(p.call).toHaveBeenCalledTimes(1);
  const failed = meter({ ...p, call: async () => ({}) }, env, true);
  await expect(failed.provider.call("{}")).rejects.toThrow();
  expect(failed.usage.estimatedUsd).toBeNull();
  expect(failed.usage.stopped).toBe(true);
});

it("separates recognized assent from current proposal, execution and scoring", () => {
  const ok = {
    ...base,
    kind: "payment-mode",
    proposalKind: "payment-mode",
    paymentUnconfirmed: true,
    body: { mode: "prepaid" },
  };
  const rows = [true, false].map((active) => ({
    intents: ["prepaid"],
    review: { recognized: true, delivered: true, active, awaiting: active },
    writes: active ? 1 : 0,
    verified: active,
    execution: active ? "payment-mode" : null,
    action: "prepaid",
    ...score(
      { action: "prepaid" },
      active
        ? ok
        : {
            ...ok,
            proposed: false,
            confirmed: false,
            kind: null,
            verified: false,
            writes: 0,
          },
      now,
    ),
  }));
  const stats = summarize(rows, 2);
  expect(stats.stages.actions).toMatchObject({
    cases: 2,
    recognized: 2,
    currentIdentityAndVersion: 1,
    ledger: 1,
    transport: 1,
    passed: 1,
  });
  expect(stats.stages.failedActions).toMatchObject({ cases: 1, accepted: 0 });
});
