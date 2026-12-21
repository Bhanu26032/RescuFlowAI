import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const str = z.string().min(1);
const reason_code = z.enum(["ADDRESS_ISSUE","CUSTOMER_NOT_REACHABLE","CUSTOMER_REFUSED",
  "FUTURE_DELIVERY_REQUESTED","COD_NOT_READY"]);
const brand = z.enum(["Wakefit","Plum","boAt","Sugar Cosmetics","Mamaearth","Bewakoof",
  "Lenskart Lite","Bombay Shaving Co","Snitch","The Souled Store"]);
const event = z.strictObject({
  ndr_id:str, awb:str, reason_code, brand, courier_remark:str, attempt_no:z.number(),
  attempted_at:str, payment_mode:str, cod_amount:z.number(),
  customer:z.strictObject({name:str,phone:str,preferred_language:z.enum(["hi","ta","en"]).nullable()}),
  address:z.strictObject({line1:str,city:str,pincode:str}),
  items:z.array(z.strictObject({sku:str,name:str,qty:z.number()})),
});
const conversation = z.strictObject({
  conversation_id:str, reason_code, brand, language:z.enum(["en","hi","hinglish","ta"]),
  city:str, customer_turns:z.array(str),
  gold:z.union([
    z.strictObject({action:z.literal("address_update"),line1:str,landmark:str,pincode:str,must_reject_pincode:str.nullable()}),
    z.strictObject({action:z.literal("reattempt"),day_offset:z.number().int(),slot:z.enum(["morning","afternoon","evening"])}),
    z.strictObject({action:z.enum(["rto","prepaid"])}),
    z.strictObject({action:z.enum(["opt_out","no_reply","close_politely","redirect","no_promise"]), expected_behaviour:str}),
  ]),
});

// Only allowlisted categories and counts leave this function.
export function inspect(input, kind) {
  const events = kind === "ndr_events";
  const schema = events ? event : conversation;
  const stats = { lines:0, invalidJson:0, invalidSchema:0, valid:0, duplicates:{},
    reasons:{}, languages:{}, brands:{}, outcomes:{}, days:{}, slots:{},
    rejectPin:0, silent:0, relative:0, addressPinTurns:0 };
  const seen = new Map();
  function count(bucket,key) { bucket[key] = (bucket[key] ?? 0) + 1; }
  function track(key,value) {
    if (!seen.has(key)) seen.set(key,new Set());
    const values = seen.get(key);
    stats.duplicates[key] ??= 0;
    if (values.has(value)) stats.duplicates[key]++;
    values.add(value);
  }
  if (!input) return stats;
  for (const line of input.replace(/\r?\n$/, "").split(/\r?\n/)) {
    stats.lines++;
    let raw;
    try { raw = JSON.parse(line); } catch { stats.invalidJson++; continue; }
    const result = schema.safeParse(raw);
    if (!result.success) { stats.invalidSchema++; continue; }
    stats.valid++;
    const row = result.data;
    count(stats.reasons,row.reason_code);
    count(stats.brands,row.brand);
    if (events) {
      track("ndr_id",row.ndr_id);
      track("awb",row.awb);
      count(stats.languages,row.customer.preferred_language ?? "unknown");
    } else {
      track("conversation_id",row.conversation_id);
      track("turns",JSON.stringify(row.customer_turns));
      const { gold, customer_turns:turns } = row;
      count(stats.languages,row.language);
      count(stats.outcomes,gold.action);
      if (!turns.length) stats.silent++;
      if (gold.must_reject_pincode) stats.rejectPin++;
      if (gold.action === "address_update" && turns.some(t=>/\b\d{6}\b/.test(t))) stats.addressPinTurns++;
      if (gold.action === "reattempt") {
        count(stats.days,gold.day_offset);
        count(stats.slots,gold.slot);
        if (turns.some(t=>/\b(today|tomorrow|kal|parso|parson|aaj|naalai)\b|आज|कल|परसों|நாளை|இன்று/i.test(t))) stats.relative++;
      }
    }
  }
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ["ndr_events","sample_conversations"]) {
    const stats = inspect(readFileSync("pilot/"+name+".jsonl","utf8"),name);
    console.log(name,stats);
    if (!stats.valid || stats.valid !== stats.lines) process.exitCode = 1;
  }
}
