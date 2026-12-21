export const names = {
  en: "English",
  hi: "हिन्दी",
  hinglish: "Hinglish",
  ta: "தமிழ்",
};
const labels = {
  reattempt: ["Reschedule", "समय बदलें", "Time badlein", "நேரம் மாற்று"],
  address: [
    "Correct address",
    "पता सुधारें",
    "Pata sudhaarein",
    "முகவரியைத் திருத்து",
  ],
  "payment-mode": [
    "Switch to prepaid",
    "प्रीपेड चुनें",
    "Prepaid chunein",
    "முன்பணம் தேர்வு",
  ],
  rto: [
    "Return parcel",
    "पार्सल लौटाएँ",
    "Parcel lautayein",
    "பார்சலைத் திருப்புங்கள்",
  ],
  confirm: ["Confirm", "पुष्टि करें", "Pakka karein", "உறுதி செய்"],
  change: ["Change details", "विवरण बदलें", "Details badlein", "விவரங்களை மாற்று"],
  send: ["Send", "भेजें", "Bhejein", "அனுப்பு"],
  message: ["Type a message", "संदेश लिखें", "Message likhein", "செய்தியை எழுதவும்"],
  help: [
    "Talk to a person",
    "किसी से बात करें",
    "Insaan se baat karein",
    "உதவி கோரு",
  ],
  stop: ["Stop messages", "संदेश बंद करें", "Messages rokein", "செய்திகளை நிறுத்து"],
  review: ["Review details", "विवरण देखें", "Details dekhein", "விவரங்களைச் சரிபார்"],
  morning: ["Morning", "सुबह", "Subah", "காலை"],
  afternoon: ["Afternoon", "दोपहर", "Dopahar", "மதியம்"],
  evening: ["Evening", "शाम", "Shaam", "மாலை"],
  house: [
    "House or flat number",
    "मकान या फ्लैट नंबर",
    "Ghar ka number",
    "வீட்டு எண்",
  ],
  street: [
    "Street or locality",
    "गली या मोहल्ला",
    "Gali ya ilaaka",
    "தெரு அல்லது பகுதி",
  ],
  landmark: ["Landmark", "नज़दीकी पहचान", "Nishaani", "அடையாளம்"],
  city: ["City", "शहर", "Shehar", "நகரம்"],
  pincode: ["Pincode", "पिनकोड", "Pincode", "அஞ்சல் குறியீடு"],
  delivery: [
    "Delivery assistance",
    "डिलीवरी सहायता",
    "Delivery madad",
    "விநியோக உதவி",
  ],
  service: [
    "Pincode serviceable",
    "यहाँ डिलीवरी संभव है",
    "Delivery mumkin hai",
    "இங்கே சேவை உள்ளது",
  ],
  check: [
    "Checking serviceability…",
    "पिनकोड की जाँच जारी है…",
    "Pincode check ho raha hai…",
    "சேவையைச் சரிபார்க்கிறோம்…",
  ],
  prepaid: [
    "Switching from COD changes the payment mode only. No payment is collected here.",
    "सिर्फ़ भुगतान का तरीका बदलेगा। यहाँ भुगतान नहीं लिया जाता।",
    "Sirf payment mode badlega. Yahan payment nahi hoti.",
    "பணம் செலுத்தும் முறை மட்டும் மாறும். இங்கே பணம் பெறப்படாது.",
  ],
  refusal: [
    "Return this parcel to the sender? Choose rescheduling if you still want it.",
    "पार्सल वापस भेजें? अगर पार्सल चाहिए तो समय बदलें।",
    "Parcel waapas bhejein? Chahiye toh time badlein.",
    "அனுப்பியவருக்குத் திருப்ப வேண்டுமா? பார்சல் வேண்டுமானால் நேரத்தை மாற்றவும்.",
  ],
  CUSTOMER_NOT_REACHABLE: [
    "We couldn’t reach you",
    "आपसे संपर्क नहीं हुआ",
    "Aapse baat nahi hui",
    "உங்களைத் தொடர்பு கொள்ள முடியவில்லை",
  ],
  CUSTOMER_REFUSED: [
    "Delivery declined",
    "डिलीवरी अस्वीकार हुई",
    "Delivery mana hui",
    "விநியோகம் மறுக்கப்பட்டது",
  ],
  ADDRESS_ISSUE: [
    "Address needs review",
    "पते की जाँच ज़रूरी है",
    "Pata check karein",
    "முகவரியைச் சரிபார்க்கவும்",
  ],
  FUTURE_DELIVERY_REQUESTED: [
    "Later delivery requested",
    "बाद में डिलीवरी चाहिए",
    "Baad mein delivery",
    "பின்னர் விநியோகிக்கக் கோரிக்கை",
  ],
  COD_NOT_READY: [
    "Cash on delivery unavailable at the door",
    "डिलीवरी पर नकद तैयार नहीं था",
    "COD taiyaar nahi tha",
    "கையில் பணம் தயாராக இல்லை",
  ],
};
export function translate(lang: keyof typeof names) {
  const i = Object.keys(names).indexOf(lang);
  return (key: string) => (labels as Record<string, string[]>)[key]?.[i] ?? key;
}
export type T = ReturnType<typeof translate>;
