import { expect, it, vi } from "vitest";
import {
  affirmative,
  timeAcceptance,
  extract,
} from "../../src/lib/security/gateway";
import { context } from "../../src/lib/ai/provider";
import { plan } from "../../src/lib/ai/agent";
import { sample } from "../decisions";
import type { Store } from "../../src/lib/db/store";
import { evaluateLocal } from "../../scripts/evaluate.mjs";
vi.mock("server-only", () => ({}));
const now = new Date("2026-01-05T05:00:00Z");
const brand = {
  name: "PrivateBrand",
  active: true,
  actions: ["reattempt" as const, "rto" as const],
  languages: ["en" as const],
  opening: "brief" as const,
  tone: "neutral" as const,
};
it.each([
  "Yes, please deliver then.",
  "That time works.",
  "Haan ji, theek hai.",
  "हाँ, ठीक है।",
  "ஆம் சரி!",
])("binds explicit consent %s", (text) =>
  expect(affirmative(text) || timeAcceptance(text)).toBe(true),
);
it.each([
  "Yes, but make it evening.",
  "ஆம், நேரத்தை மாற்ற வேண்டும்",
  "No, tomorrow instead.",
  "yes if possible",
  "हाँ शायद",
  "haan agar",
  "ஆம் ஆனால்",
  "yes to previous",
  "yes, flat 4",
])("rejects changed or uncertain consent %s", (text) =>
  expect(affirmative(text) || timeAcceptance(text)).toBe(false),
);
it.each(["No", "nahi", "नहीं", "இல்லை"])("recognizes negation %s", (word) =>
  expect(extract(word, now).reject).toBe(true),
);
it.each([
  "abhi nahi",
  "अभी नहीं",
  "இப்போது இல்லை",
  "I'm busy, later",
  "only if possible",
  "prepaid and tomorrow morning",
])("prevents premature return for %s", async (text) => {
  const result = await plan(
    {} as Store,
    brand,
    "en",
    "CUSTOMER_REFUSED",
    {},
    extract(text, now),
    sample({ intent: "refuse", refusal: "refused" }),
    now,
  );
  expect(result.action).toBeUndefined();
});
it("keeps mixed-language meaning and discards protected words", () => {
  const local = extract("CanaryName abhi nahi but kl evng human help", now);
  const projected = context(
    {
      language: "en",
      reason: "CUSTOMER_NOT_REACHABLE",
      state: "COLLECTING_DETAILS",
      brand,
      kind: "reply",
      now,
      local,
    },
    48,
  );
  expect(projected).not.toMatch(/CanaryName|PrivateBrand/);
  expect(JSON.parse(projected).words).toEqual(
    expect.arrayContaining(["nahi", "but", "human", "help"]),
  );
  expect(local).toMatchObject({ date: "2026-01-06", slot: "evening" });
});
it("scores fields independently of action labels without sending gold to inference", async () => {
  const result = await evaluateLocal(
    JSON.stringify({
      conversation_id: "fixture",
      reason_code: "CUSTOMER_NOT_REACHABLE",
      language: "en",
      brand: "Plum",
      city: "synthetic",
      customer_turns: ["later"],
      gold: { action: "reattempt", day_offset: 1, slot: "morning" },
    }),
    async (input: unknown) => {
      expect(input).not.toHaveProperty("gold");
      return { action: "reattempt", day_offset: 2, slot: "morning" };
    },
  );
  expect(result.matched).toBe(1);
  expect(result.fields).toMatchObject({
    day_offset: { correct: 0 },
    slot: { correct: 1 },
  });
});
