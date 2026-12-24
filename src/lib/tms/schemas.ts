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
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}
// Keep the minimum required NDR projection.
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
export const page = z
  .object({
    data: z.array(ndr).max(50),
    page: z.number().int().positive().optional(),
    per_page: z.number().int().positive().max(50).optional(),
    total: z.number().int().nonnegative().optional(),
    next_page: z.number().int().positive().max(10000).nullable(),
  })
  .refine(
    (p) =>
      p.data.length <= (p.per_page ?? 50) &&
      (p.total === undefined || p.total >= p.data.length) &&
      (p.next_page === null || p.next_page > (p.page ?? 0)),
  );
export const receipt = z.object({
  success: z.literal(true),
  reference: id.optional(),
});
// A write response is scoped by the original POST. A later GET cannot
// independently prove which request produced the same snapshot.
export function shipmentReceipt(awb: string, action: Action) {
  const common = z.object({ awb: z.literal(awb), status: text });
  const proof = (() => {
    switch (action.kind) {
      case "reattempt":
        return common.extend({
          status: z.literal("REATTEMPT_SCHEDULED"),
          next_attempt: z.object({
            date: z.literal(action.body.date),
            slot: z.literal(action.body.slot),
          }),
        });
      case "payment-mode":
        return common.extend({
          payment_mode: z.literal("PREPAID_PENDING"),
        });
      case "rto":
        return common.extend({ status: z.literal("RTO_CONFIRMED") });
      case "opt-out":
        return common.extend({ opted_out: z.literal(true) });
      case "address":
        return common.extend({
          address: z.object({
            line1: z.literal(action.body.line1),
            landmark: z.literal(action.body.landmark),
            city: z.literal(action.body.city),
            pincode: z.literal(action.body.pincode),
          }),
        });
    }
  })();
  return proof.transform((): z.infer<typeof receipt> => ({ success: true }));
}
// Only explicit per-key proof can resolve an uncertain mutation. Ordinary
// sandbox events have no such proof. Discard free-text details at the boundary.
const proof = z.object({
  idempotency_key: z.uuid(),
  action: z.string(),
  success: z.boolean(),
  reference: id.optional(),
});
const historyEvent = z
  .object({
    at: z.iso.datetime({ offset: true }),
    event: text,
    detail: z.string(),
    idempotency_key: z.never().optional(),
  })
  .transform(({ at, event }) => ({ at, event }));
export const shipment = z.object({
  awb: id,
  status: text.optional(),
  opted_out: z.boolean().optional(),
  payment_mode: z.enum(["COD", "PREPAID_PENDING"]).optional().catch(undefined),
  timeline: z.array(z.union([proof, historyEvent])).optional(),
});
export const service = z.object({
  pincode: pin,
  valid: z.boolean(),
  serviceable: z.boolean(),
});
export const tenant = z.object({
  tenant_id: z.string().min(1),
  api_key: z.string().trim().min(1),
});
