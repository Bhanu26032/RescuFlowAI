import "server-only";
import { z } from "zod";
import { deliveryWindow } from "../policies/schedule";

const text = z.string().trim().min(1).max(500);
export const id = z.string().regex(/^[\w-]{1,128}$/);
export const pin = z.string().regex(/^[1-9]\d{5}$/);
export const reason = z.enum([
  "ADDRESS_ISSUE",
  "CUSTOMER_NOT_REACHABLE",
  "FUTURE_DELIVERY_REQUESTED",
  "CUSTOMER_REFUSED",
  "COD_NOT_READY",
]);
export const sandbox = z.strictObject({
  reason_code: reason,
  language: z.enum(["en", "hi", "hinglish", "ta"]),
  customer_name: text,
});
export const command = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("reattempt"),
    body: z.strictObject({
      date: z.iso.date(),
      slot: z.enum(["morning", "afternoon", "evening"]),
      note: z.string().max(500),
    }),
  }),
  z.strictObject({
    kind: z.literal("address"),
    body: z.strictObject({
      line1: text.regex(
        /^(?:(?:house|flat|plot|door|unit|h\.?no|no)\.?\s*(?:no\.?)?\s*)?#?\s*(?:[a-z][- /]?)?\d+[a-z]?(?:[-/]\w+)*(?:[ ,]|$)/i,
      ),
      landmark: text,
      city: text,
      pincode: pin,
    }),
  }),
  z.strictObject({
    kind: z.literal("payment-mode"),
    body: z.strictObject({ mode: z.literal("prepaid") }),
  }),
  z.strictObject({
    kind: z.literal("rto"),
    body: z.strictObject({ reason: text.regex(/\p{L}/u) }),
  }),
  z.strictObject({ kind: z.literal("opt-out"), body: z.strictObject({}) }),
]);
export type Action = z.infer<typeof command>;
export function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Fault("invalid");
  return parsed.data;
}
export function validate(action: Action, now: number) {
  const parsed = checked(command, action);
  if (parsed.kind === "reattempt")
    checked(deliveryWindow(new Date(now)), parsed.body);
  return parsed;
}
export class Fault extends Error {
  constructor(
    readonly code:
      | "invalid"
      | "response"
      | "auth"
      | "rejected"
      | "network"
      | "timeout"
      | "cancelled"
      | "throttled"
      | "transient"
      | "deadline"
      | "conflict"
      | "unserviceable"
      | "storage",
    readonly status?: number,
  ) {
    super(code);
  }
}
// Provisional envelopes. Only retain fields used by this adapter.
export const ndr = z.object({
  brand: z.string().trim().min(1).max(100).optional(),
  attempted_at: z.iso.datetime({ offset: true }).optional(),
  ndr_id: id,
  awb: id,
  reason_code: reason,
  customer: z
    .object({
      phone: z.string().regex(/^(?:\+?91)?[6-9]\d{9}$/),
      preferred_language: z.enum(["hi", "en", "ta", "hinglish"]).nullish(),
    })
    .optional(),
});
export type Ndr = z.infer<typeof ndr>;
export const page = z.object({
  items: z.array(ndr).max(50),
  next_page: z.number().int().positive().max(10000).nullable(),
});
export const receipt = z.object({
  success: z.literal(true),
  reference: id.optional(),
});
export const shipment = z.object({
  awb: id,
  timeline: z
    .array(
      z.object({
        idempotency_key: z.uuid(),
        action: z.string(),
        success: z.boolean(),
        reference: id.optional(),
      }),
    )
    .optional(),
});
export const service = z.object({ serviceable: z.boolean() });
export const tenant = z.object({ api_key: z.string().trim().min(1) });
