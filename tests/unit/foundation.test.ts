import { expect, it } from "vitest";
import { features, foundation } from "../../src/lib/config/schema";
import { deliveryWindow } from "../../src/lib/policies/schedule";
import { inspect } from "../../scripts/inspect.mjs";

it("needs no feature keys and disables evaluation by default", () => {
  expect(foundation.parse({}).ENABLE_EVAL_API).toBe(false);
  expect(foundation.parse({ENABLE_EVAL_API:"true"}).ENABLE_EVAL_API).toBe(true);
});
it.each([{ENABLE_EVAL_API:"yes"}, {APP_BASE_URL:"local"}, {POLL_INTERVAL_SECONDS:"0"}])("rejects bad settings %j", env => {
  expect(foundation.safeParse(env).success).toBe(false);
});
it("requires service credentials only on activation", () => {
  for (const feature of Object.values(features)) expect(feature.safeParse({}).success).toBe(false);
  expect(features.db.safeParse({DATABASE_URL:"https://example.invalid"}).success).toBe(false);
});
const midnight = deliveryWindow(new Date("2025-12-31T18:30:00Z"));
it.each([
  ["2025-12-31",false], ["2026-01-01",true], ["2026-01-02",true],
  ["2026-01-03",true], ["2026-01-04",false], ["2026-01-05",false],
  ["2026-01-32",false],
] as const)("checks %s at IST midnight", (date, expected) => {
  expect(midnight.safeParse({date,slot:"morning"}).success).toBe(expected);
});
it("accepts day three before IST midnight, rejects day four", () => {
  const window = deliveryWindow(new Date("2025-12-31T18:29:59Z"));
  for (const slot of ["morning","afternoon","evening"])
    expect(window.safeParse({date:"2026-01-03",slot}).success).toBe(true);
  expect(window.safeParse({date:"2026-01-03",slot:"night"}).success).toBe(false);
  expect(deliveryWindow(new Date("2026-01-05T12:00Z")).safeParse({date:"2026-01-09",slot:"evening"}).success).toBe(false);
});
it("counts repeats and rejects malformed rows without leaking values", () => {
  const row = JSON.stringify({conversation_id:"hidden",reason_code:"ADDRESS_ISSUE",
    brand:"Plum",language:"en",city:"hidden",customer_turns:["hidden"],gold:{action:"rto"}});
  const report = inspect([row,row,"{","{}"].join("\n"),"sample_conversations");
  expect(report).toMatchObject({valid:2,invalidJson:1,invalidSchema:1,duplicates:{turns:1,conversation_id:1}});
  expect(JSON.stringify(report)).not.toContain("hidden");
});
