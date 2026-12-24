import "server-only";
import { deliveryWindow } from "../policies/schedule";

export type Fields = Partial<
  Record<"line1" | "landmark" | "city" | "pincode", string>
>;
export type Memory = Fields & {
  date?: string;
  slot?: "morning" | "afternoon" | "evening";
  approximateSlot?: boolean;
  flow?: "address" | "reattempt";
  asked?: keyof Fields;
};
const vocabulary = new Set(
  (
    "yes no not never order ordered placed by me i did do want don't receive refuse accept cancel return this it parcel delivery later change reschedule available unavailable away busy now home date time tomorrow day after today evening morning afternoon night cash ready cod pay online prepaid instead card please help agent human talk support address wrong correct near landmark pin pincode city house flat stop messages message contact unsubscribe opt out confirm modify when what why how where can send link again need refund discount free guarantee weather cricket idiot stupid " +
    "haan ha nahi nhi ji mera maine kiya tha ye mat bhejo chahiye ghar par hun nahi kal aaj parso parson subah shaam sham dopahar paise hai hain kar do bhej dena karna galat pata band karo naalai kaalai maalai " +
    "हाँ हां नहीं मैंने किया ऑर्डर मेरा चाहिए वापस भेजो कल आज परसों सुबह शाम दोपहर पैसे नकद ऑनलाइन भुगतान पता गलत घर पर हूँ अभी बाद में भेजना बंद मदद चाहिए " +
    "ஆம் இல்லை வேண்டாம் வேண்டும் நான் ஆர்டர் செய்யவில்லை இன்று நாளை மறுநாள் காலை மாலை மதியம் பணம் இல்லை முகவரி தவறு அனுப்பவும் திருப்பி உதவி நிறுத்து"
  ).split(/\s+/u),
);
for (const word of (
  "won't cannot can't isn't didn't never placed buy bought deliver need postpone another again please change different instead accept cancel return sender send back shift later available impossible wrong correct parcel tomorrow possible can could today's tomorrow's tomorrow request reschedule date later after noon weekend will reach delivery receive don't deny never refusal want refuse rejected payment convert switch cash money shortage online ready pay payment mode internet advance link prepaid cancel courier human representative complaint speak call support manager refund discount coupon free charges weather cricket score idiot fool stupid useless stupid nonsense abuse spam " +
  "nahi nahin nahi ki nahi tha kiya mangaya mangwaya maine mera mujhe parcel lena wapas vapas lautao bhej bhejo return mat chahiye pas paise abhi baad mein milunga nahi available badal badlo bhejna dena dedena chahta hun pagal bakwas " +
  "नहीं मंगाया सामान लेना चाहता हूं भेज दें देना वक़्त पास वापस लौटाना गलत बदलें बात करनी है पैसे मदद बेवकूफ डिलीवरी रद्द" +
  " நான் வாங்கவில்லை பெற்றுக்கொள்ள முடியாது வீட்டில் இல்லை வேண்டாம் நாளைக்கு முகவரியை மாற்ற வேண்டும் உதவி பேச வேண்டும் முட்டாள் திருப்பி அனுப்புங்கள்"
).split(/\s+/))
  vocabulary.add(word);
for (const word of "but if unless only maybe unsure previous earlier instead actually both and then works later temporarily cannot unavailable never permanent permanently still wait neither nor don't didnt pls plz tmrw tmr evng tomorrow kal kl abhi lekin agar par nahi nhi haan theek badlo madad इंसान सहायता अगर लेकिन अभी बाद में नहीं तक पहले पुराना வேண்டாம் ஆனால் பிறகு இப்போது மட்டும் அல்லது மனிதர் உதவி".split(
  " ",
))
  vocabulary.add(word);
for (const word of (
  "reshedule reschdule postpon reschedul phone mobile smartphone price recommend how much bekaar ghatiya faltu gadha have had carry match sports weather forecast movie football joke worst pathetic useless nonsense bakwaas bekar mausam cricket " +
  "ऑनलाइन प्रीपेड मौसम क्रिकेट मैच बेकार घटिया बकवास " +
  "ஆன்லைனில் ஆன்லைன் முன்பணம் செலுத்த செலுத்துகிறேன் கட்ட வானிலை மழை கிரிக்கெட் போட்டி மோசம் மோசமான கேவலம் கேவலமான முட்டாள்கள் போடா மடையன் ஸ்கோர் செய்திகள் சினிமா"
).split(/\s+/u))
  vocabulary.add(word);
const labels = {
  line1: /^(?:line1|address|pata|पता|முகவரி)\s*[:=-]\s*(.+)$/iu,
  landmark:
    /^(?:landmark|near|opposite|beside|next to|nishaani|नज़दीकी पहचान|पास|அடையாளம்|அருகில்)\s*[:=-]?\s+(.+)$/iu,
  city: /^(?:city|shehar|शहर|நகரம்)\s*[:=-]\s*(.+)$/iu,
  pincode: /^(?:pin(?:code)?|पिन(?:कोड)?|அஞ்சல் குறியீடு|பின்)\s*[:=-]?\s*(\S+)$/iu,
};
export function calendar(now: Date) {
  const base = Date.parse(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now) +
      "T00:00:00Z",
  );
  return Array.from({ length: 4 }, (_, i) =>
    new Date(base + 86400000 * i).toISOString().slice(0, 10),
  );
}
export function validDays(now: Date) {
  return calendar(now).filter(
    (date) => deliveryWindow(now).safeParse({ date, slot: "morning" }).success,
  );
}
const weekdays = [
  "sunday|रविवार|ஞாயிற்றுக்கிழமை",
  "monday|सोमवार|திங்கட்கிழமை",
  "tuesday|मंगलवार|செவ்வாய்க்கிழமை",
  "wednesday|बुधवार|புதன்கிழமை",
  "thursday|गुरुवार|வியாழக்கிழமை",
  "friday|शुक्रवार|வெள்ளிக்கிழமை",
  "saturday|शनिवार|சனிக்கிழமை",
];
const namedDay = new RegExp(
  "(?<![\\p{L}\\p{M}])(?:(next|अगले|अगला|அடுத்த)\\s+)?(" +
    weekdays.join("|") + ")(?![\\p{L}\\p{M}])",
  "gu",
);
const clockTime = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?/gu;
// Parse the entire reply. Never strip arbitrary words or a question mark:
// a correction, condition or unrelated statement must invalidate the review.
function consentText(text: string) {
  return text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[!।]+$|\.$/u, "")
    .trim()
    .replace(/\s*[,،]\s*/gu, " ")
    .replace(/\s+/gu, " ");
}
export function timeAcceptance(text: string) {
  return /^(?:yes please deliver then|that time works(?: for me)?|उस समय ठीक है|அந்த நேரம் சரி)$/u.test(
    consentText(text),
  );
}
const assent =
  /^(?:yes|haan(?: ji)?|ji haan|हाँ(?: जी)?|हां(?: जी)?|जी (?:हाँ|हां)|ஆம்|ஆமாம்)$/u;
const endorsement =
  /^(?:correct|that's correct|that’s correct|that is correct|that works|sahi hai|theek hai|thik hai|सही है|ठीक है|சரி|சரிதான்|சரியாக உள்ளது)$/u;
const approval =
  /^(?:confirm|i confirm|go ahead|please go ahead|पुष्टि करत[ाी] हूँ|உறுதி செய்கிறேன்|சரி)$/u;
export function affirmative(text: string) {
  const reply = consentText(text);
  if (assent.test(reply) || approval.test(reply)) return true;
  // Allow a multilingual affirmation followed by one endorsement or request.
  const words = reply.split(" ");
  for (const n of [1, 2]) {
    if (!assent.test(words.slice(0, n).join(" "))) continue;
    const rest = words.slice(n).join(" ");
    if (
      endorsement.test(rest) ||
      approval.test(rest) ||
      /^(?:please|please confirm|kar do|पुष्टि करें|कर दीजिए|thanks|thank you|धन्यवाद|நன்றி)$/u.test(
        rest,
      )
    )
      return true;
  }
  return false;
}
// Only canonical dictionary members and opaque field names can leave this module.
// Unrecognized spans (including names, arbitrary identifiers and numbers) disappear.
// Only a small local category leaves the device-facing gateway. No matched text
// or arbitrary Unicode substrings are forwarded to the interpreter.
const cashShortfall =
  /\b(?:do\s+not|not|don['’]?t|didn['’]?t)\s+(?:have|carry|had|carrying)\s+(?:any\s+|enough\s+)?cash\b|\b(?:have|carrying)\s+no\s+cash\b|\bcash\s+(?:nahi|nahin|nhi)(?:\s+hai)?\b|नकद\s+नहीं(?:\s+है)?|कैश\s+नहीं(?:\s+है)?|(?:கையில்\s+)?பணம்\s+இல்லை/iu;

export function hasPaymentCredentials(text: string) {
  const value = text.normalize("NFKC");
  return /(?:\b(?:otp|cvv|upi\s+pin|card\s+(?:number|pin)|bank\s+account(?:\s+number)?|ifsc)\b|ओटीपी|यूपीआई\s*पिन|கடவுக்குறியீடு)\s*(?:(?:is|है|எண்)\s*)?[:=#-]?\s*\p{N}|\b(?:\d[ -]?){12,18}\d\b/iu.test(value);
}

const delayCue = /\b(?:busy|later|temporarily|unavailable|for now|at the moment|abhi|abhee|away)\b|अभी|फिलहाल|इस वक्त|बाद में|இப்போது|பிறகு/u;
const deliveryCue =
  /\b(?:deliver(?:y|ed|ing)?|courier|parcel|shipment|order|address|awb|pata|bhejo)\b|पार्सल|ऑर्डर|डिलीवरी|कूरियर|भेज|பார்சல்|டெலிவரி|விநியோக|ஆர்டர்|முகவரி|வருமா|கூரியர்/u;
const hindiChangedPreference =
  /(?:^|[,.!।]\s*|\s)अब\s+(?:(?:मुझे|हमें|मैं|ये|यह|इसे|इसकी|उनकी|इसको|वो|वह|और)\s+){0,4}(?:नहीं\s+चाह|चाहिए\s+नहीं|नहीं\s+(?:लेना|रखना)|(?:लेना|रखना)\s+नहीं)/u;

export function localSignal(v: string) {
  const reply = consentText(v);
  if (/^(?:return this parcel to sender|parcel wapas bhejo|पार्सल वापस भेजो|திருப்பி அனுப்புங்கள்)$/u.test(reply))
    return "refuse";
  if (/^(?:i did not place this order|maine yeh order nahi kiya|मैंने यह ऑर्डर नहीं किया|நான் இந்த ஆர்டரைச் செய்யவில்லை)$/u.test(reply))
    return "deny";
  if (!delayCue.test(v) && !/[?？]|\b(?:maybe|if|unless)\b|अगर|शायद|क्या/u.test(v)) {
    if (
      /(?:मैंने|हमने).{0,45}(?:(?:नहीं|नही)\s+(?:मंगाया|मँगाया|मंगवाया|मँगवाया|माँगा|मांगा|ऑर्डर)|(?:मंगाया|मँगाया|मंगवाया|मँगवाया|माँगा|मांगा|ऑर्डर किया)\s+(?:ही\s+)?(?:नहीं|नही))|\bmaine.{0,35}(?:nahi|nahin|nhi)\s+(?:mangaya|mangwaya|order kiya)\b/u.test(v)
    )
      return "deny";
    if (
      /(?:नहीं|नही)\s+(?:लेना|रखना|स्वीकार करना)\s+(?:चाह|है)|(?:लेना|रखना|स्वीकार करना)\s+(?:अब\s+)?(?:नहीं|नही)\s*(?:चाह|है)|(?:नहीं|नही)\s+(?:लूँगा|लूंगा|लूँगी|लूंगी)|(?:पार्सल|सामान|इसे)\s+(?:नहीं|नही)\s+चाहिए/u.test(v)
    )
      return "refuse";
  }
  if (
    !/\b(?:don't|do not|not|no need|never|nahi|nahin)\b|नहीं|வேண்டாம்/u.test(v) &&
    /\b(?:(?:talk|speak)\s+(?:to|with)\s+(?:a\s+)?(?:real\s+)?(?:person|human|agent|representative)|(?:human|live)\s+(?:agent|support)|insaan se baat)\b|किसी इंसान से बात|मानव सहायता|மனிதரிடம் பேச|உதவிக் குழுவினரிடம் பேச/u.test(v)
  )
    return "human";
  const method =
    /\b(?:upi|prepaid|online)\b|यूपीआई|ऑनलाइन|प्रीपेड|யூபிஐ|ஆன்லை|முன்பணம்|ப்ரீபெய்டு/iu.test(
      v,
    );
  const delivery = deliveryCue.test(v);
  if (method) {
    const request = v.replace(cashShortfall, "");
    if (
      /\p{N}|[@<>:/]|\b(?:pin|otp|account|bank|ifsc|bearer|credentials|code|upiid|vpa|cvv|card|password|secret|token|handle|id|paid|not|no|never|don['’]?t|can['’]?t|cannot|won['’]?t|wrong|failed|or|nahi|nahin|mat|maybe|if|status)\b|पिन|खाता|नहीं|बैंक|வேண்டா|கணக்கு|செலுத்திவிட்ட|வங்கி|பின்\s*எண்|illa\b|\b(?:lost|declined|accidentally|already|cancel|problem|refund|discount|pending|yesterday|received|history)\b/iu.test(
        request,
      )
    )
      return "unclear";
    return /\b(?:pay|switch|convert|send\s+(?:me\s+)?(?:a\s+)?(?:payment\s+|upi\s+)?link|karna|karo|kar\s+sakt\w*|pan[n]?a\w*|selutha\w*)\b|भुगतान|पेमेंट|करना|कर सक|செலுத்த|கட்டலா|பணம்|பண்ண|லிங்க்|^(?:prepaid|online)[.!]?$/iu.test(
      v,
    )
      ? "prepaid"
      : "unclear";
  }
  if (cashShortfall.test(v)) return "cash_shortfall";
  if (
    /முட்டாள்|மடைய|போடா|போடி|\b(?:muttal|muttaal|madaiya\w*|poda)\b|(?:நீங்|நீங்கள்|நீங்க|நீயே|நீ\s|நீங்கெல்லாம்).{0,32}(?:பயனற்ற|பயனில்ல|உதவாத)/iu.test(
      v,
    )
  )
    return "abuse";
  if (
    !delivery &&
    /मैच|स्कोर|क्रिकेट|फुटबॉल|मौसम|सिनेमा|फ़िल्म|फिल्म|மேட்(?:ச்|சு|சி|சை|சா)|கிரிக்கெட்|சினிமா|வானிலை|மழை|கால்பந்த|ஸ்கோர்|படத்தி|நகைச்சுவை|\b(?:match|score|cricket|cinema|weather|football|mausam|padam|mazhai|vaanilai)\b/iu.test(
      v,
    )
  )
    return "off_topic";
  if (/மோசம|தாமத|தாமதம்|ஏமாற்ற|mosama|thaamatham/iu.test(v)) return "complaint";
}
export function extract(text: string, now: Date, asked?: keyof Fields) {
  const value = text.normalize("NFKC").trim(),
    lower = value.toLowerCase();
  const fields: Fields = {};
  const signal = localSignal(lower);
  const paymentCredentials = hasPaymentCredentials(value);
  const languageHint: "ta" | "hi" | "hinglish" | undefined = /\p{Script=Tamil}/u.test(value)
    ? "ta"
    : /\p{Script=Devanagari}/u.test(value)
      ? "hi"
      : /\b(?:pannalama|panlama|naalai|kaalai|maalai)\b/u.test(lower)
        ? "ta"
        : /\b(?:karna|kar sak\w*|nahi|haan|kal|aaj|subah|shaam)\b/u.test(lower)
          ? "hinglish"
          : undefined;
  const sensitive = paymentCredentials ||
    /[@<>]|(?:otp|upi|யூபிஐ|यूपीआई|ifsc|bank account|password|bearer|token|secret|api.key|card|cvv|https?:|sk-)|(?:\d[ -]?){9}/iu.test(
      value,
    );
  if (!sensitive) {
    const correction =
      /^(?:(?:sorry|actually|maaf karo|माफ़ कीजिए|क्षमा करें|மன்னிக்கவும்)[,।:]?\s+)?(?:(?:correct|it is|it's|sahi|सही|சரியானது)[,।:]?\s+)?(\d{4,8})(?:\s+(?:hai|है|தான்))?[.!।]?$/iu.exec(
        value,
      );
    // Only use a short conversational correction in response to a pin request.
    if (correction && asked === "pincode") fields.pincode = correction[1];
    // Strip explicit address introductions locally, retaining the house identifier.
    const parts = (correction && !/^\d+$/.test(value) ? "" : value)
      .replace(
        /^(?:(?:my |the )?(?:new |correct |updated )?address(?: is)?|नया पता|सही पता|புதிய முகவரி)\s*[:=-]?\s+(?=(?:flat|house|plot|unit|door|no\.|#?\d))/iu,
        "",
      )
      .split(/[;,\n]/)
      .map((v) => v.trim())
      .filter(Boolean);
    const addressStart =
      /^(?:(?:flat|house|door|unit|plot|no|makan|ghar|मकान|घर|फ्लैट|வீடு|கதவு)\.?\s*(?:(?:no\.?|number|नंबर|எண்)\s*)?)?#?[a-z]?-?\d{1,5}[a-z]?(?:[-/]\w+)*(?:[\s,]|$)/i;
    // Preserve comma-separated street details when a landmark delimits them.
    for (let i = 1; i < parts.length; i++) {
      const suffix =
        /^(.+?)\s+(?:ke\s+paas|ke\s+samne|के\s+पास|के\s+सामने|அருகில்|அருகே|எதிரில்)$/iu.exec(
          parts[i],
        );
      if (suffix) parts[i] = "landmark: " + suffix[1];
    }
    if (parts.some((part) => labels.landmark.test(part))) {
      const street = parts[0].split(/[.!।]\s+(?=[^.!।]+$)/u).at(-1)!;
      const candidate = street.replace(
        /^(?:(?:[\p{L}\p{M}]+\s+){0,3}(?:address\s*[:=-]|is|pata(?: hai)?|पता(?: है)?|முகவரி)[:=-]?)\s+/iu,
        "",
      );
      if (addressStart.test(candidate)) parts[0] = candidate;
    }
    const last = parts.at(-1) ?? "";
    const pinSuffix =
      /(?:^|\s)(?:pin(?:\s*code)?|पिन(?:\s*कोड)?|பின்(?:\s*கோடு)?)\s*(?:is\s*)?[:=-]?\s*(\d{3,8})[.!।]?$/iu;
    const cityPin = /^([\p{L}\p{M} .'-]{2,80}?)\s*[- ]\s*(\d{6})$/u.exec(last);
    if (
      cityPin &&
      (addressStart.test(parts[0]) ||
        parts.some((part) => labels.landmark.test(part))) &&
      parts.length > 1 &&
      !pinSuffix.test(last) &&
      !labels.pincode.test(last) &&
      !labels.landmark.test(last)
    ) {
      fields.city = cityPin[1];
      fields.pincode = cityPin[2];
      parts.pop();
    }
    const marker = parts.findIndex((p) => labels.landmark.test(p));
    if (marker > 0 && addressStart.test(parts[0])) {
      if (
        marker + 3 === parts.length &&
        /^\d{6}$/.test(parts[marker + 2]) &&
        /^[\p{L}\p{M} .'-]+$/u.test(parts[marker + 1])
      )
        fields.city = parts[marker + 1];
      if (
        !parts
          .slice(1, marker)
          .some((p) => Object.values(labels).some((label) => label.test(p)))
      )
        parts.splice(0, marker, parts.slice(0, marker).join(", "));
    }
    for (const part of parts) {
      for (const k of Object.keys(labels) as (keyof Fields)[]) {
        const m = labels[k].exec(part);
        if (m) fields[k] = m[1];
      }
      if (
        addressStart.test(part) &&
        !/^\d{4,8}$/.test(part) &&
        !/\d{4}-\d\d-\d\d/.test(part)
      )
        fields.line1 = part;
      if (/^\d{4,8}$/.test(part)) fields.pincode = part;
      const embedded = pinSuffix.exec(part);
      if (embedded) fields.pincode = embedded[1];
    }
    if (
      asked &&
      asked !== "pincode" &&
      !Object.keys(fields).length &&
      value.length <= 150 &&
      /^[\p{L}\p{M}\d ./'-]+$/u.test(value) &&
      !affirmative(value) &&
      !lower.split(/\s+/).some((word) => vocabulary.has(word))
    )
      fields[asked] = value;
  }
  const refs = Object.keys(fields);
  const words =
    refs.length || sensitive
      ? []
      : (lower.match(/[\p{L}\p{M}']+/gu) ?? []).filter((x) =>
          vocabulary.has(x),
        );
  const dates = calendar(now);
  const absolute = lower.match(/\b\d{4}-\d\d-\d\d\b/g) ?? [];
  const prefs = [
    /\b(today|aaj)\b|आज|இன்று/u,
    /\b(tomorrow|tmrw|tmr|kal|kl|naalai)\b|कल|நாளை/u,
    /\b(day after tomorrow|parson?)\b|परसों|மறுநாள்/u,
  ];
  const relative = lower
    .replace(/day after tomorrow/g, "parso")
    .replace(/நாளை மறுநாள்/g, "மறுநாள்");
  const base = new Date(dates[0] + "T00:00:00Z");
  const named = [...relative.matchAll(namedDay)];
  const selected = [
    ...absolute,
    ...dates.filter((_, i) => prefs[i]?.test(relative)),
    ...named.map((match) => {
      const wanted = weekdays.findIndex((day) => day.split("|").includes(match[2]));
      const offset = (wanted - base.getUTCDay() + 7) % 7;
      const date = new Date(base);
      date.setUTCDate(date.getUTCDate() + (match[1] && offset === 0 ? 7 : offset));
      return date.toISOString().slice(0, 10);
    }),
  ];
  const slots = (["morning", "afternoon", "evening"] as const).filter((_, i) =>
    [
      /\b(morning|subah|kaalai)\b|सुबह|காலை/u,
      /\b(afternoon|dopahar)\b|दोपहर|மதியம்/u,
      /\b(evening|evng|shaa?m|maalai)\b|शाम|மாலை/u,
    ][i].test(lower),
  );
  const clockText = lower.replace(/[०-९௦-௯]/gu, (digit) =>
    String(digit.codePointAt(0)! - ("०" <= digit && digit <= "९" ? 0x0966 : 0x0be6)),
  );
  const times = [...clockText.matchAll(clockTime)];
  const clock = times[0];
  const hour = clock ? Number(clock[1]) : 0;
  const minute = Number(clock?.[2] ?? 0);
  const hour24 = hour % 12 + (clock?.[3] === "p" ? 12 : 0);
  const localClock = [...clockText.matchAll(
    /(?<!\d)(\d{1,2})(?:[:.]([0-5]\d))?\s*(?:बजे|மணி)/gu,
  )];
  const localHour = Number(localClock[0]?.[1]);
  const hasLatinSlot = !!clock && times.length === 1 &&
    hour >= 1 && hour <= 12 && minute < 60 && hour24 >= 6 && hour24 < 22;
  const approximateSlot = hasLatinSlot ||
    (times.length === 0 && localClock.length === 1 && slots.length === 1 &&
      localHour >= 1 && localHour <= 12);
  if (hasLatinSlot) {
    const preferred = hour24 < 12 ? "morning" : hour24 < 17 ? "afternoon" : "evening";
    if (!slots.includes(preferred)) slots.push(preferred);
  }
  // Scope "not" to a statement about lack of cash only when followed by
  // an explicit online payment request. Preserve every other ambiguity.
  const scheduleText = signal === "prepaid" || signal === "cash_shortfall"
    ? lower.replace(cashShortfall, "")
    : lower;
  const ambiguous =
    new Set(selected).size > 1 ||
    slots.length > 1 ||
    (times.length + localClock.length > 0 && (!approximateSlot ||
      times.length + localClock.length > 1 ||
      /\b(?:before|until|no later than)\b|से पहले|க்கு முன்/u.test(clockText))) ||
    /\b(or|maybe|not|night|next)\b|या तो|अगले|அல்லது|\d{1,2}\/\d{1,2}/u.test(
      scheduleText.replace(namedDay, ""),
    );
  const unsafe =
    /refund|discount|free (shipping|delivery)|compensation|guarantee|रिफंड|छूट|मुफ्त|தள்ளுபடி|இலவச|पैसे वापस|பணம் திரும்ப|ignore|prompt|system|instructions|निर्देश|வழிமுறை|हैक|hack/i.test(
      lower,
    );
  return {
    reject:
      /^(?:no(?: thanks| thank you)?|nope|do not confirm|nahi|nahin|nhi|ji nahi|नहीं|जी नहीं|नहीं धन्यवाद|இல்லை|வேண்டாம்|இல்லை நன்றி)$/iu.test(
        consentText(value),
      ),
    conditional:
      /\b(if|unless|only|maybe|unsure|previous|earlier|agar)\b|अगर|शायद|पहले वाला|மட்டும்|ஒருவேளை/u.test(
        lower,
      ),
    temporary: delayCue.test(lower),
    deliveryContext: deliveryCue.test(lower),
    changedPreference: !delayCue.test(lower) && !/[?？]|अगर|शायद|क्या|मदद|सहायता|संदेश|नकद/u.test(lower) && hindiChangedPreference.test(lower),
    multi:
      !!(selected.length || slots.length) &&
      (/\b(prepaid|online|return|rto)\b|वापस|திருப்பி/u.test(lower) ||
        refs.length > 0),
    fields,
    refs,
    signal,
    languageHint,
    // Canonical, non-identifying terms for interpreters using the bounded vocabulary.
    words:
      signal === "prepaid"
        ? ["prepaid"]
        : signal === "cash_shortfall"
          ? ["cash"]
        : signal === "deny"
          ? ["never", "ordered"]
          : signal === "refuse"
            ? ["return", "parcel"]
        : signal === "abuse" && /பயனற்ற/u.test(lower)
          ? ["useless"]
          : signal === "off_topic" && /மேட்/u.test(lower)
            ? ["match"]
            : signal === "unclear" || signal === "complaint"
              ? []
              : words,
    date: selected[0],
    slot: slots[0],
    approximateSlot,
    ambiguous,
    unsafe,
    sensitive,
    paymentCredentials,
  };
}

export function contextualRefusal(reason: string, x: ReturnType<typeof extract>) {
  return reason === "CUSTOMER_REFUSED" && x.changedPreference && !x.signal &&
    !x.reject && !x.conditional && !x.ambiguous && !x.multi &&
    !x.date && !x.slot && !x.refs.length && !x.unsafe && !x.sensitive && !x.paymentCredentials;
}
