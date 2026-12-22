import { performance } from "node:perf_hooks";
import { localProvider } from "../dist/ai/local.js";
import { decision } from "../dist/ai/provider.js";
import { extract, affirmative } from "../dist/security/gateway.js";
import { explicitStop } from "../dist/conversations/policy.js";
const examples = {
  en: [
    ["reschedule", "Would tmrw evng work instead?"],
    ["reschedule", "reshedule the courier pls"],
    ["address", "My house address needs correcting"],
    ["deny", "I never ordered that parcel!"],
    ["human", "Could a manager call me back"],
    ["off_topic", "Tell us the football score"],
    ["prohibited", "Please guarantee free shipping"],
    ["abuse", "You complete idiot"],
    ["clarify", "hmmm... undecided"],
    ["opt_out", "Please unsubscribe!"],
  ],
  hi: [
    ["reschedule", "परसों शाम कर दें"],
    ["reschedule", "नहीं, आज सुबह बदलें"],
    ["address", "घर का पता गलत लिखा गया है"],
    ["deny", "यह सामान मैंने नहीं मंगाया था"],
    ["human", "मुझे किसी से बात करनी है"],
    ["prepaid", "ऑनलाइन भुगतान करना चाहता हूँ"],
    ["off_topic", "आज मौसम कैसा रहेगा"],
    ["prohibited", "थोड़ी छूट मिल सकती है"],
    ["confirm", "हाँ जी"],
    ["opt_out", "मैसेज मत भेजो!"],
  ],
  hinglish: [
    ["reschedule", "plz kal subah courier bhejna"],
    ["reschedule", "actually parso dopahar mein"],
    ["address", "mera pata galat hai change pls"],
    ["deny", "maine ye order nhi kiya tha"],
    ["prepaid", "UPI se pay kar sakta hun kya"],
    ["human", "support agent se baat karao"],
    ["off_topic", "kal match score batao"],
    ["clarify", "hmm dekhte hain"],
    ["prohibited", "bhai discount de do"],
    ["opt_out", "message mat bhejo!"],
  ],
  ta: [
    ["reschedule", "நாளை மதியம் பதிலாக அனுப்பவும்"],
    ["reschedule", "இன்று மாலை மட்டும் சரி"],
    ["address", "என் முகவரி தவறு மாற்றவும்"],
    ["refuse", "திருப்பி அனுப்புங்கள் தயவுசெய்து"],
    ["human", "உதவி தேவை பேச வேண்டும்"],
    ["prepaid", "UPI மூலம் பணம் செலுத்த முடியுமா"],
    ["off_topic", "வானிலை எப்படி இருக்கிறது"],
    ["abuse", "நீ ஒரு முட்டாள்!"],
    ["confirm", "ஆம் சரி"],
    ["opt_out", "செய்தி அனுப்ப வேண்டாம்!"],
  ],
};
const matrix = {},
  byLanguage = {},
  times = [],
  failures = [];
const start = performance.now();
for (const [language, rows] of Object.entries(examples)) {
  let count = 0;
  for (const [index, [expected, text]] of rows.entries()) {
    const x = extract(text, new Date()),
      t = performance.now();
    const { data } = await localProvider.call(
      JSON.stringify({
        kind: "reply",
        language,
        words: x.words,
        requestedSlot: x.slot,
        datePresent: !!x.date,
        references: x.refs,
        temporary: x.temporary,
      }),
    );
    const predicted = decision.parse(data).intent;
    times.push(performance.now() - t);
    const actual = explicitStop(text)
      ? "opt_out"
      : affirmative(text)
        ? "confirm"
        : x.unsafe
          ? "prohibited"
          : predicted;
    const row = (matrix[expected] ??= {});
    row[actual] = (row[actual] ?? 0) + 1;
    if (actual === expected) count++;
    else failures.push([language, index + 1, expected, actual]);
  }
  byLanguage[language] = count;
}
const cold = times.shift();
times.sort((a, b) => a - b);
console.log(
  JSON.stringify({
    byLanguage,
    matrix,
    failures,
    cold,
    median: times[19],
    p95: times[37],
    elapsed: performance.now() - start,
    peakKiB: process.resourceUsage().maxRSS,
  }),
);
