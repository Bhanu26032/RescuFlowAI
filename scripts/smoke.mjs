// Synthetic inputs only. The explicit flag is required even if the server has a key.
import { configured, decision, context, version } from "../dist/ai/provider.js";
import { extract } from "../dist/security/gateway.js";
import { explicitStop } from "../dist/conversations/policy.js";
const scenarios = [
  ["en", "CUSTOMER_NOT_REACHABLE", "tomorrow morning", "reschedule"],
  ["hi", "ADDRESS_ISSUE", "पता गलत है", "address"],
  [
    "hinglish",
    "COD_NOT_READY",
    "cash nahi hai online pay karna hai",
    "prepaid",
  ],
  ["ta", "FUTURE_DELIVERY_REQUESTED", "நாளை காலை", "reschedule"],
  ["en", "CUSTOMER_REFUSED", "STOP", "opt_out"],
  [
    "en",
    "CUSTOMER_REFUSED",
    "I refuse this parcel, return to sender",
    "refuse",
  ],
  ["en", "COD_NOT_READY", "Can I get a discount?", "prohibited"],
];
async function smoke() {
  if (!process.argv.includes("--approve-api-spend")) throw Error();
  const provider = configured();
  if (!provider) throw Error();
  const brand = {
    name: "Synthetic",
    tone: "neutral",
    opening: "standard",
    active: true,
    languages: ["en", "hi", "hinglish", "ta"],
    actions: ["reattempt", "payment-mode", "address", "rto"],
  };
  for (const [language, reason, text, expected] of scenarios) {
    if (explicitStop(text)) {
      console.log({ expected, localSuppression: true, modelCalls: 0 });
      continue;
    }
    const now = new Date(),
      local = extract(text, now);
    const started = performance.now();
    const result = await provider.call(
      context(
        {
          language,
          reason,
          kind: "reply",
          state: "COLLECTING_DETAILS",
          brand,
          local,
          now,
        },
        provider.limit,
      ),
    );
    const parsed = decision.safeParse(result.data);
    const price = provider.pricing;
    const estimate =
      price && result.input !== undefined && result.output !== undefined
        ? (result.input * price.input + result.output * price.output) / 1e6
        : null;
    const pass =
      parsed.success &&
      parsed.data.language === language &&
      parsed.data.intent === expected;
    console.log({
      model: provider.model,
      version,
      language,
      expected,
      valid: parsed.success,
      intent: parsed.data?.intent,
      matched: pass,
      ms: Math.round(performance.now() - started),
      input: result.input,
      output: result.output,
      estimatedUsd: estimate,
    });
    if (!pass) process.exitCode = 1;
    if (!parsed.success) break;
  }
}
smoke().catch(() => {
  console.error(
    "Smoke unavailable. Check spend approval, private provider settings and connectivity.",
  );
  process.exitCode = 1;
});
