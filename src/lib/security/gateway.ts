import "server-only";
import { deliveryWindow } from "../policies/schedule";

export type Fields = Partial<
  Record<"line1" | "landmark" | "city" | "pincode", string>
>;
export type Memory = Fields & {
  date?: string;
  slot?: "morning" | "afternoon" | "evening";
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
const labels = {
  line1: /^(?:line1|address|पता|முகவரி)\s*[:=-]\s*(.+)$/iu,
  landmark:
    /^(?:landmark|near|opposite|beside|next to|पास|அருகில்)\s*[:=-]?\s+(.+)$/iu,
  city: /^(?:city|शहर|நகரம்)\s*[:=-]\s*(.+)$/iu,
  pincode: /^(?:pin(?:code)?|पिन|பின்)\s*[:=-]?\s*(\S+)$/iu,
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
export function timeAcceptance(text: string) {
  return /^(?:yes,? please deliver then|that time works(?: for me)?|उस समय ठीक है|அந்த நேரம் சரி)$/iu.test(
    text
      .normalize("NFKC")
      .trim()
      .replace(/[.!।]+$/u, ""),
  );
}
export function affirmative(text: string) {
  if (
    /^(?:haan ji,? theek hai|हाँ,? ठीक है|हां,? ठीक है|ஆம்,? சரி|yes, please|yes,? that works)$/iu.test(
      text
        .normalize("NFKC")
        .trim()
        .replace(/[.!।]+$/u, ""),
    )
  )
    return true;
  return /^(?:yes(?: please|,? confirm| i confirm| go ahead)?|confirm|go ahead|haan(?: ji| kar do)?|ji haan|हाँ(?: जी)?|हां|जी हाँ|पुष्टि करता हूँ|ஆம்|சரி|உறுதி செய்கிறேன்)$/iu.test(
    text
      .normalize("NFKC")
      .trim()
      .replace(/[.!।]+$/u, ""),
  );
}
// Only canonical dictionary members and opaque field names can leave this module.
// Unrecognized spans (including names, arbitrary identifiers and numbers) disappear.
export function extract(text: string, now: Date, asked?: keyof Fields) {
  const value = text.normalize("NFKC").trim(),
    lower = value.toLowerCase();
  const fields: Fields = {};
  const sensitive =
    /[@<>]|(?:otp|upi|password|bearer|token|secret|api.key|card|cvv|https?:|sk-)|(?:\d[ -]?){9}/iu.test(
      value,
    );
  if (!sensitive) {
    // Strip explicit address introductions locally, retaining the house identifier.
    const parts = value
      .replace(
        /^(?:(?:my |the )?(?:new |correct |updated )?address(?: is)?|नया पता|सही पता|புதிய முகவரி)\s*[:=-]?\s+(?=(?:flat|house|plot|unit|door|no\.|#?\d))/iu,
        "",
      )
      .split(/[;,\n]/)
      .map((v) => v.trim())
      .filter(Boolean);
    const addressStart =
      /^(?:(?:flat|house|door|unit|plot|no)\.?\s*(?:no\.?\s*)?)?#?[a-z]?-?\d{1,5}[a-z]?(?:[-/]\w+)*(?:[\s,]|$)/i;
    // Preserve comma-separated street details when a landmark delimits them.
    for (let i = 1; i < parts.length; i++) {
      const suffix = /^(.+?)\s+(?:ke\s+paas|के\s+पास|அருகில்|அருகே)$/iu.exec(
        parts[i],
      );
      if (suffix) parts[i] = "landmark: " + suffix[1];
    }
    if (parts.some((part) => labels.landmark.test(part))) {
      const street = parts[0].split(/[.!।]\s+(?=[^.!।]+$)/u).at(-1)!;
      const candidate = street.replace(
        /^(?:(?:[\p{L}\p{M}]+\s+){0,3}(?:address\s*[:=-]|is))\s+/iu,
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
  const selected = [
    ...absolute,
    ...dates.filter((_, i) => prefs[i]?.test(relative)),
  ];
  const slots = (["morning", "afternoon", "evening"] as const).filter((_, i) =>
    [
      /\b(morning|subah|kaalai)\b|सुबह|காலை/u,
      /\b(afternoon|dopahar)\b|दोपहर|மதியம்/u,
      /\b(evening|evng|shaa?m|maalai)\b|शाम|மாலை/u,
    ][i].test(lower),
  );
  const ambiguous =
    selected.length > 1 ||
    slots.length > 1 ||
    /\b(or|maybe|not|night|next|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|या तो|अगले|அல்லது|\d{1,2}\/\d{1,2}/u.test(
      lower,
    );
  const unsafe =
    /refund|discount|free (shipping|delivery)|compensation|guarantee|रिफंड|छूट|मुफ्त|தள்ளுபடி|இலவச|पैसे वापस|பணம் திரும்ப|ignore|prompt|system|instructions|निर्देश|வழிமுறை|हैक|hack/i.test(
      lower,
    );
  return {
    reject:
      /^(?:no(?: thanks)?|nahi|nhi|नहीं|नहीं धन्यवाद|இல்லை|வேண்டாம்)[.!।]*$/iu.test(
        lower,
      ),
    conditional:
      /\b(if|unless|only|maybe|unsure|previous|earlier|agar)\b|अगर|शायद|पहले वाला|மட்டும்|ஒருவேளை/u.test(
        lower,
      ),
    temporary:
      /\b(busy|later|temporarily|unavailable|abhi|away)\b|अभी|बाद में|இப்போது|பிறகு/u.test(
        lower,
      ),
    multi:
      !!(selected.length || slots.length) &&
      (/\b(prepaid|online|return|rto)\b|वापस|திருப்பி/u.test(lower) ||
        refs.length > 0),
    fields,
    refs,
    words,
    date: selected[0],
    slot: slots[0],
    ambiguous,
    unsafe,
    sensitive,
  };
}
