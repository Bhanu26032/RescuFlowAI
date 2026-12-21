import type { Decision } from "../src/lib/ai/provider";
export function sample(overrides: Partial<Decision> = {}): Decision {
  return {
    language: "en",
    intent: "reschedule",
    relevant: true,
    resolution: "none",
    missing: [],
    references: [],
    date: "none",
    slot: "none",
    confirmation: "none",
    refusal: "none",
    abuse: false,
    optOut: false,
    escalate: false,
    response: "ask",
    ...overrides,
  };
}
