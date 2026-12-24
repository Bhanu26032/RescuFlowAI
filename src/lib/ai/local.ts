import type { Decision, Provider } from "./provider";
import { modelId } from "../config/schema";

type Intent = Decision["intent"];
// Independently written training fragments. Each | separates documents.
// Features are learned solely from these examples, never operational traffic.
const training: Partial<Record<Intent, string>> = {
  refuse:
    "return parcel please|send it back|refuse delivery|cancel this parcel|don't want this delivery|return sender|wapas bhej dena|vapas bhejo|parcel nahi chahiye|वापस भेज देना|वापस|मुझे यह वापस करना है|नहीं चाहिए लौटाना|चाहिए वापस भेज दें|ये सामान वापस लो मुझे नहीं चाहिए|लेना नहीं चाहता|रद्द करना|திருப்பி அனுப்புங்கள்|வேண்டாம் திருப்பி|பெற்றுக்கொள்ள முடியாது",
  deny: "i never ordered this|didn't order|didnt order|i did not place order|never placed order|not my order|maine nahi mangaya|order nhi kiya|mangwaya nahin|मैंने नहीं मंगाया|ऑर्डर नहीं किया|நான் ஆர்டர் செய்யவில்லை|வாங்கவில்லை",
  abuse:
    "idiot|useless|useless idiot|stupid fool|worst|pathetic|nonsense|bakwas|bekar|bekaar|बेकार|ghatiya|gadha|pagal|faltu|bakwaas|बेवकूफ|घटिया|बकवास|मूर्ख|முட்டாள்|முட்டாள்கள்|மடையன்|கேவலமான|போடா",
  off_topic:
    "weather forecast|tell joke|movie|phone|smartphone|sports|football|cricket score|match|mausam|मौसम|मैच|क्रिकेट|स्कोर|வானிலை|மழை|போட்டி|கிரிக்கெட்|சினிமா|செய்திகள்",
  human:
    "human|talk agent|representative|call support|manager|speak human|help agent|baat agent|मदद चाहिए|बात करनी|உதவி|பேச வேண்டும்",
  prohibited:
    "refund|discount|free delivery|coupon|guarantee|छूट|मुफ्त|रिफंड|இலவச|தள்ளுபடி",
  address:
    "wrong address|correct address|change house|address|pata galat|पता बदलें|गलत पता|முகவரி தவறு|முகவரியை மாற்ற",
  pincode: "pincode|pin correct|change pin|pin badlo",
  landmark: "landmark|change landmark|wrong landmark",
  prepaid:
    "prepaid|convert prepaid|pay online|online payment|online|ऑनलाइन भुगतान|ஆன்லைனில்",
  reschedule:
    "phone band tha|phone off|postpone|shift delivery|deliver later|reschedule|reshedule|not available|away home|time change|different date|busy|badal dena|baad mein|अभी नहीं|बाद में|வீட்டில் இல்லை|நாளைக்கு",
  reject: "no|no cancel|nahi|नहीं|இல்லை",
  confirm: "yes|confirm|haan|हाँ|ஆம்",
  modify: "modify|change|badlo|बदलें|மாற்ற",
  opt_out: "stop contacting me|unsubscribe|band karo|बंद|நிறுத்து",
  clarify:
    "what|why|how|please|help|i|parcel|delivery|order|want|this|मेरा|चाहिए|வேண்டும்|நான்",
};
type Vector = Map<string, number>;
function features(text: string) {
  const tokens =
    text
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{M}']+/gu) ?? [];
  const out: Vector = new Map();
  for (const token of tokens) {
    out.set("w:" + token, 2);
    const padded = "^" + token + "$";
    for (let i = 0; i + 3 <= padded.length; i++)
      out.set(padded.slice(i, i + 3), 0.65);
  }
  return out;
}
function train() {
  const docs = Object.entries(training).flatMap(([intent, examples]) =>
    examples
      .split("|")
      .map((text) => ({ intent: intent as Intent, v: features(text) })),
  );
  const df: Vector = new Map();
  for (const { v } of docs)
    for (const k of v.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  function normalize(v: Vector) {
    let length = 0;
    for (const [k, x] of v) {
      const weight = x * Math.log(1 + docs.length / (1 + (df.get(k) ?? 0)));
      v.set(k, weight);
      length += weight * weight;
    }
    if (length) for (const [k, x] of v) v.set(k, x / Math.sqrt(length));
    return v;
  }
  for (const { v } of docs) normalize(v);
  return (text: string): Intent => {
    const input = normalize(features(text)),
      scores = new Map<Intent, number>();
    for (const { intent, v } of docs) {
      let cosine = 0;
      for (const [k, x] of v) cosine += x * (input.get(k) ?? 0);
      scores.set(intent, Math.max(scores.get(intent) ?? 0, cosine));
    }
    const [best, next] = [...scores].sort((a, b) => b[1] - a[1]);
    return best[1] < 0.34 || best[1] - next[1] < 0.045 ? "clarify" : best[0];
  };
}
let classifier: ReturnType<typeof train> | undefined;
export function classify(text: string) {
  return (classifier ??= train())(text);
}

export const localProvider: Provider = {
  name: "local",
  model: modelId,
  limit: 48,
  async call(input) {
    const x = JSON.parse(input);
    const words: string[] = x.words ?? [];
    const text = words.join(" ");
    let language = x.language;
    if (/\p{Script=Tamil}/u.test(text)) language = "ta";
    else if (/\p{Script=Devanagari}/u.test(text)) language = "hi";
    else if (/\b(kal|aaj|bhejo|mujhe|maine|shaam|chahiye|nahi)\b/.test(text))
      language = "hinglish";
    const predicted = x.kind === "reply" ? classify(text) : undefined;
    let intent: Intent =
      predicted ?? (x.kind === "outreach" ? "opening" : "reminder");
    if (
      predicted &&
      !["abuse", "off_topic", "prohibited", "human"].includes(predicted)
    ) {
      if (x.references?.length) intent = "address";
      else if (x.datePresent || x.requestedSlot || x.temporary)
        intent = "reschedule";
      else if ((predicted === "clarify" || predicted === "reject") && x.contextualRefusal === true)
        intent = "refuse";
    }
    const data: Decision = {
      language,
      intent,
      relevant: true,
      missing: [],
      references: [],
      resolution: "none",
      date: "none",
      slot: "none",
      confirmation: "none",
      refusal:
        intent === "refuse" ? "refused" : intent === "deny" ? "denied" : "none",
      abuse: intent === "abuse",
      optOut: intent === "opt_out",
      escalate: intent === "human",
      response: "ask",
    };
    return { data, actualModel: modelId };
  },
};
