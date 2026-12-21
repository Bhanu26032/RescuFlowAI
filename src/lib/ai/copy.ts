import type { Brand, Decision } from "./provider";
import { safeOutbound } from "../conversations/policy";
import { reason } from "../tms/schemas";
export type Lang = Decision["language"];
const lines = {
  warm: ["Hello!", "नमस्ते!", "Namaste!", "வணக்கம்!"],
  formal: [
    "Dear customer,",
    "प्रिय ग्राहक,",
    "Priya grahak,",
    "அன்புள்ள வாடிக்கையாளரே,",
  ],
  intro: [
    "We couldn't complete delivery.",
    "डिलीवरी नहीं हो सकी।",
    "Delivery nahi ho paayi.",
    "பொருளை வழங்க முடியவில்லை.",
  ],
  reminder: [
    "A quick reminder.",
    "एक छोटा सा अनुस्मारक।",
    "Ek chhota sa reminder.",
    "ஒரு நினைவூட்டல்.",
  ],
  CUSTOMER_NOT_REACHABLE: [
    "We couldn't reach you. When is convenient?",
    "आपसे संपर्क नहीं हो पाया। कब डिलीवरी लेंगी या लेंगे?",
    "Aapse baat nahi ho paayi. Delivery kab theek rahegi?",
    "உங்களைத் தொடர்புகொள்ள முடியவில்லை. எப்போது வசதியாக இருக்கும்?",
  ],
  ADDRESS_ISSUE: [
    "Which part of your address needs correction?",
    "पते में क्या सुधार चाहिए?",
    "Pate mein kya sudharna hai?",
    "முகவரியில் எதைத் திருத்த வேண்டும்?",
  ],
  FUTURE_DELIVERY_REQUESTED: [
    "Which date and time of day would suit you?",
    "कौन सी तारीख और समय ठीक रहेगा?",
    "Kaunsi date aur time theek rahega?",
    "எந்தத் தேதியும் நேரமும் வசதியாக இருக்கும்?",
  ],
  CUSTOMER_REFUSED: [
    "Would you like to receive the parcel or return it?",
    "पार्सल लेना चाहेंगे या वापस भेजना है?",
    "Parcel lena hai ya wapas bhejna hai?",
    "பார்சலைப் பெற விரும்புகிறீர்களா அல்லது திருப்பி அனுப்ப வேண்டுமா?",
  ],
  COD_NOT_READY: [
    "Would you prefer another delivery time or online prepayment?",
    "फिर से डिलीवरी चाहिए या पहले ऑनलाइन भुगतान करना चाहेंगे?",
    "Dobara delivery chahiye ya pehle online payment karenge?",
    "வேறு நேரத்தில் வழங்கலாமா அல்லது முன்கூட்டியே ஆன்லைனில் செலுத்த விரும்புகிறீர்களா?",
  ],
  date: [
    "What date works for delivery?",
    "डिलीवरी किस तारीख को चाहिए?",
    "Delivery kis date ko chahiye?",
    "எந்தத் தேதியில் வழங்கலாம்?",
  ],
  slot: [
    "Morning, afternoon or evening?",
    "सुबह, दोपहर या शाम?",
    "Subah, dopahar ya shaam?",
    "காலை, மதியம் அல்லது மாலை?",
  ],
  invalid: [
    "Choose today through three days ahead, excluding Sunday.",
    "आज से अगले तीन दिनों तक रविवार छोड़कर चुनें।",
    "Aaj se agle teen din tak Sunday chhod kar chunein.",
    "இன்று முதல் அடுத்த மூன்று நாட்களுக்குள் ஞாயிறு தவிரத் தேர்ந்தெடுக்கவும்.",
  ],
  morning: ["morning", "सुबह", "subah", "காலை"],
  afternoon: ["afternoon", "दोपहर", "dopahar", "மதியம்"],
  evening: ["evening", "शाम", "shaam", "மாலை"],
  reattempt: [
    "Request another delivery for this date and slot?",
    "इस तारीख और समय पर फिर से डिलीवरी का अनुरोध करें?",
    "Is date aur time par dobara delivery ki request karein?",
    "இந்தத் தேதியிலும் நேரத்திலும் மீண்டும் வழங்கக் கோரலாமா?",
  ],
  line1: [
    "Please give the house or flat number and street.",
    "मकान या फ्लैट नंबर और सड़क का नाम बताएं।",
    "House ya flat number aur street batayein.",
    "வீட்டு எண் மற்றும் தெருப் பெயரைத் தெரிவிக்கவும்.",
  ],
  landmark: [
    "Which landmark is nearby?",
    "पास की कोई पहचान बताएं।",
    "Paas ka landmark batayein.",
    "அருகிலுள்ள அடையாளம் என்ன?",
  ],
  city: ["Which city?", "कौन सा शहर?", "Kaunsa shehar?", "எந்த ஊர்?"],
  pincode: [
    "Please give the six-digit delivery pincode.",
    "छह अंकों का पिनकोड बताएं।",
    "Chhe digit ka pincode batayein.",
    "ஆறு இலக்க அஞ்சல் குறியீட்டைத் தெரிவிக்கவும்.",
  ],
  unavailable: [
    "I couldn't check serviceability. Please retry later.",
    "अभी जाँच नहीं हो पाई। बाद में फिर कोशिश करें।",
    "Abhi check nahi ho paaya. Baad mein retry karein.",
    "இப்போது சரிபார்க்க முடியவில்லை. பின்னர் முயலவும்.",
  ],
  unsupported: [
    "That area isn't served. Is there another delivery address?",
    "यहाँ सेवा नहीं है। कोई दूसरा पता है?",
    "Yahan service nahi hai. Koi doosra address hai?",
    "இந்தப் பகுதிக்குச் சேவை இல்லை. வேறு முகவரி உள்ளதா?",
  ],
  address: [
    "Use the corrected address and landmark you supplied, pincode ending",
    "आपका सुधारा हुआ पता और पहचान इस्तेमाल करें? पिन के आखिरी अंक",
    "Aapka naya pata aur landmark use karein? PIN ke last digits",
    "நீங்கள் கொடுத்த புதிய முகவரி மற்றும் அடையாளத்தைப் பயன்படுத்தலாமா? கடைசி அஞ்சல் இலக்கங்கள்",
  ],
  "payment-mode": [
    "Switch from cash to prepaid? The delivery system sends the payment link.",
    "नकद की जगह प्रीपेड करें? भुगतान लिंक डिलीवरी सिस्टम भेजता है।",
    "Cash se prepaid karein? Payment link delivery system bhejta hai.",
    "பணத்திற்குப் பதிலாக முன்பணம் செலுத்தும் முறைக்கு மாற்றலாமா? கட்டண இணைப்பை விநியோக அமைப்பு அனுப்பும்.",
  ],
  rto: [
    "Should we request return to the sender?",
    "क्या पार्सल भेजने वाले को वापस भेजें?",
    "Parcel sender ko wapas bhejein?",
    "அனுப்பியவருக்கே பார்சலைத் திருப்பி அனுப்பலாமா?",
  ],
  clarify: [
    "How can I help with this delivery?",
    "डिलीवरी में क्या मदद चाहिए?",
    "Delivery mein kya madad chahiye?",
    "இந்த விநியோகத்தில் என்ன உதவி வேண்டும்?",
  ],
  redirect: [
    "I can only help with delivery.",
    "मैं सिर्फ डिलीवरी में मदद कर सकता हूँ।",
    "Sirf delivery mein madad kar sakte hain.",
    "விநியோகம் பற்றி மட்டுமே உதவ முடியும்.",
  ],
  close: [
    "I'll end this chat here. Take care.",
    "बातचीत यहीं समाप्त करते हैं। धन्यवाद।",
    "Chat yahin khatam karte hain. Dhanyavaad.",
    "இந்த உரையாடலை இங்கே முடிக்கிறேன். நன்றி.",
  ],
  human: [
    "This needs a support agent's review.",
    "सहायता टीम की समीक्षा चाहिए।",
    "Support team ka review chahiye.",
    "உதவிக் குழுவின் ஆய்வு தேவை.",
  ],
  stop: [
    "Messages stopped.",
    "संदेश बंद कर दिए गए हैं।",
    "Messages band kar diye hain.",
    "செய்திகள் நிறுத்தப்பட்டன.",
  ],
  done: [
    "The delivery system accepted the change.",
    "डिलीवरी सिस्टम ने बदलाव स्वीकार किया।",
    "Delivery system ne change accept kiya.",
    "விநியோக அமைப்பு மாற்றத்தை ஏற்றது.",
  ],
  paidMode: [
    "Prepaid mode is set. The delivery system handles the link. Payment is unconfirmed.",
    "प्रीपेड मोड चुना गया। लिंक डिलीवरी सिस्टम भेजता है। भुगतान की पुष्टि नहीं हुई है।",
    "Prepaid mode set hai. Link delivery system bhejta hai. Payment confirm nahi hai.",
    "முன்பணம் முறை தேர்வானது. இணைப்பை விநியோக அமைப்பு அனுப்பும். கட்டணம் உறுதியாகவில்லை.",
  ],
  uncertain: [
    "I can't verify the change yet. It needs review.",
    "बदलाव की पुष्टि नहीं हुई है। जाँच ज़रूरी है।",
    "Change confirm nahi hua. Review chahiye.",
    "மாற்றத்தை உறுதிப்படுத்த முடியவில்லை. ஆய்வு தேவை.",
  ],
};
export function say(l: Lang, k: keyof typeof lines) {
  return safeOutbound(lines[k][["en", "hi", "hinglish", "ta"].indexOf(l)]);
}
export function opening(
  l: Lang,
  code: string,
  b: Brand,
  reminder: boolean,
  style: Decision["response"],
) {
  const r = reason.parse(code);
  const options = {
    CUSTOMER_NOT_REACHABLE: ["reattempt"],
    ADDRESS_ISSUE: ["address"],
    FUTURE_DELIVERY_REQUESTED: ["reattempt"],
    CUSTOMER_REFUSED: ["reattempt", "rto"],
    COD_NOT_READY: ["reattempt", "payment-mode"],
  };
  const eligible = options[r].every((k) => b.actions.some((a) => a === k));
  const question = eligible
    ? r
    : r === "COD_NOT_READY" && b.actions.includes("payment-mode")
      ? "payment-mode"
      : b.actions.includes("reattempt")
        ? "date"
        : "clarify";
  const explain = style === "explain" && b.opening === "standard";
  return [
    b.tone === "neutral" ? "" : say(l, b.tone),
    reminder
      ? say(l, "reminder")
      : explain || r === "ADDRESS_ISSUE" || r === "CUSTOMER_NOT_REACHABLE"
        ? say(l, "intro")
        : "",
    say(l, question),
    explain && question === "FUTURE_DELIVERY_REQUESTED" ? say(l, "slot") : "",
  ]
    .filter(Boolean)
    .join(" ");
}
