import { describe, it, expect, vi } from "vitest";
import { configured, decision } from "../../src/lib/ai/provider";
import { classify, localProvider } from "../../src/lib/ai/local";
import { shipmentReceipt } from "../../src/lib/tms/schemas";
vi.mock("server-only", () => ({}));
describe("local classifier", () => {
  it("uses the local model without an API key", () => {
    vi.stubEnv("AI_PROVIDER", "local");
    try {
      expect(configured()).toBe(localProvider);
      vi.stubEnv("AI_MODEL", "unknown");
      expect(() => configured()).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it.each([
    ["???", "clarify"],
    ["reschedul", "reschedule"],
    ["refund", "prohibited"],
    ["वापस", "refuse"],
    ["manager", "human"],
    ["முகவரி", "address"],
  ])("calibrates development example %s", (text, intent) =>
    expect(classify(text)).toBe(intent),
  );
  it("detects native script switching and validates the output", async () => {
    for (const [word, lang] of [
      ["कल", "hi"],
      ["காலை", "ta"],
      ["shaam", "hinglish"],
    ]) {
      const result = await localProvider.call(
        JSON.stringify({ kind: "reply", language: "en", words: [word] }),
      );
      expect(decision.parse(result.data).language).toBe(lang);
    }
  });
});
it("requires matching shipment, date, slot and status", () => {
  const proof = shipmentReceipt("lab", {
    kind: "reattempt",
    body: { date: "2026-12-23", slot: "morning", note: "" },
  });
  const valid = {
    awb: "lab",
    status: "REATTEMPT_SCHEDULED",
    next_attempt: { date: "2026-12-23", slot: "morning" },
  };
  expect(proof.parse(valid)).toEqual({ success: true });
  for (const invalid of [
    { awb: "other" },
    { status: "NDR" },
    { next_attempt: { ...valid.next_attempt, slot: "evening" } },
    { next_attempt: null },
  ])
    expect(proof.safeParse({ ...valid, ...invalid }).success).toBe(false);
  expect(proof.safeParse({ success: true }).success).toBe(false);
});
it("drops the payment link and rejects an unverified payment mode", () => {
  const proof = shipmentReceipt("lab", {
    kind: "payment-mode",
    body: { mode: "prepaid" },
  });
  const response = {
    awb: "lab",
    status: "NDR",
    payment_mode: "PREPAID_PENDING",
    payment_link: "https://example.invalid/",
  };
  expect(proof.parse(response)).toEqual({ success: true });
  expect(proof.safeParse({ ...response, payment_mode: "COD" }).success).toBe(
    false,
  );
});
