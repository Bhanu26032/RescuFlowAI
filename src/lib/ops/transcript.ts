import "server-only";
import { extract, type Fields } from "../security/gateway";

function escapeRegexLiteral(value: string) {
  // This pattern is passed to RegExp directly, so only regex syntax needs escaping.
  return value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}

export function maskTranscript(text: string, known: Fields | null, at: Date) {
  const value = text.normalize("NFKC");
  const fields = { ...known, ...extract(value, at).fields };
  const details = [
    known?.line1, known?.landmark, known?.city,
    fields.line1, fields.landmark, fields.city,
  ];
  let visible = value;
  for (const raw of new Set(details)) {
    const detail = raw?.normalize("NFKC");
    if (detail && detail.length >= 2)
      visible = visible.replace(new RegExp(escapeRegexLiteral(detail), "giu"), "[private detail]");
  }
  return visible
    .replace(/(?:https?:\/\/|www\.)[^\s]+/gi, "[private link]")
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+(?:\.[\p{L}]{2,})?/gu, "[private contact]")
    .replace(/(?:\+?\d[ ()-]*){9,}\d/gu, "[private number]")
    .replace(/\b\d{6}\b/gu, "[private code]")
    .replace(/\b(?:bearer\s+|sk-)[\w.-]+/giu, "[private credential]")
    .replace(/\b(?:api[- ]?key|password|otp|token)\s*[:=]\s*\S+/giu, "[private credential]")
    .replace(/(?:\b(?:my name is|name\s*[:=-]|my address is|address\s*[:=-])|मेरा नाम|मेरा पता|என் பெயர்|என் முகவரி)\s*[^,.;!?\n]+/giu, "[private detail]");
}
