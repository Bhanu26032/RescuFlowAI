import { it, expect, vi } from "vitest";
import { extract, affirmative } from "../../src/lib/security/gateway";
import { operatingCosts } from "../../src/lib/ops/costs";
vi.mock("server-only", () => ({}));
const parse = (text: string) => extract(text, new Date("2026-12-22T06:00:00Z"));
it.each([
  "Can I pay online?",
  "Switch my order to prepaid.",
  "Could I switch from COD to prepaid now?",
  "UPI se payment kar sakta hu please?",
  "Online payment karna hai ji",
  "क्या यूपीआई से भुगतान कर सकती हूँ",
  "யூபிஐ மூலம் பணம் செலுத்த முடியுமா",
  "indha parcel ku UPI la pay pannalama",
  "என் parcel online payment பண்ணலாமா",
])("recognizes method requests without forwarding identifiers %s", (text) => {
  const r = parse(text);
  expect(r.signal).toBe("prepaid");
  expect(r.words).toEqual(["prepaid"]);
});
it.each([
  "UPI is only an example",
  "my last online payment failed",
  "do not switch to prepaid",
  "can I pay online or later?",
  "UPI PIN is private",
  "Pay via UPI user@example.invalid",
  "my bank account can pay online",
  "online OTP 123456",
  "Can I pay online if there is a discount?",
  "UPI வேண்டாம்",
  "यूपीआई से भुगतान नहीं करना",
  "I paid online yesterday",
  "maybe I will pay online",
  "I can’t pay online",
])(
  "does not propose a payment for negative, ambiguous or sensitive input %s",
  (text) => {
    const r = parse(text);
    expect(r.signal).not.toBe("prepaid");
    expect(r.words).toEqual([]);
  },
);
it.each([
  ["I don't have cash.", undefined],
  ["Cash nahi hai.", "hinglish"],
  ["मेरे पास नकद नहीं है।", "hi"],
  ["என்னிடம் பணம் இல்லை.", "ta"],
] as const)("recognizes a cash shortfall without permission to switch", (text, languageHint) => {
  expect(parse(text)).toMatchObject({ signal: "cash_shortfall", languageHint });
});
it.each([
  ["ஐபிஎல் மேட்சில் யார் ஜெயித்தது?", "off_topic"],
  ["நீங்கள் ஒரு முட்டாள்", "abuse"],
  ["neenga muttaal", "abuse"],
  ["இந்த பார்சல் சேவை மோசமாக உள்ளது", "complaint"],
  ["delivery romba thaamatham", "complaint"],
  ["சினிமாவில் புதிய படம் எது", "off_topic"],
  ["இன்று மழை வந்தால் parcel வருமா?", undefined],
])("distinguishes Tamil context %s", (text, signal) =>
  expect(parse(text!).signal).toBe(signal),
);
it("separates Tamil consent, refusal and a corrected time", () => {
  expect(affirmative("ஆமாம் சரிதான்!")).toBe(true);
  expect(affirmative("ஆம் ஆனால் நேரம் மாற்ற வேண்டும்")).toBe(false);
  expect(parse("வேண்டாம்").reject).toBe(true);
  expect(parse("மாற்றம் நாளை மாலை").slot).toBe("evening");
  expect(parse("naalai kaalai parcel").slot).toBe("morning");
});
it("allocates INR once per shipment and distinguishes missing costs from zero", () => {
  const stats = { shipments: 5, initiated: 3, rescued: 2, cost: "0.1" };
  const env = {
    USD_TO_INR: "80",
    HOSTING_INR_PER_SHIPMENT: "2",
    MESSAGING_INR_PER_SHIPMENT: "0",
    OTHER_INR_PER_SHIPMENT: "0.6",
  };
  expect(operatingCosts(stats, env)).toMatchObject({
    ai: 8,
    hosting: 10,
    messaging: 0,
    other: 3,
    total: 21,
    perAction: 7,
    perRescue: 10.5,
  });
  expect(operatingCosts({ ...stats, rescued: 0 }, env).perRescue).toBeNull();
  expect(operatingCosts(stats, {}).total).toBeNull();
  expect(operatingCosts({ ...stats, cost: null }, env).perAction).toBeNull();
});
