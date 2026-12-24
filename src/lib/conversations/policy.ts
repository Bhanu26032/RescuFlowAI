import "server-only";
import { z } from "zod";
import { Fault, checked } from "../tms/schemas";
import { Store, transaction } from "../db/store";
import type { PoolClient } from "pg";
import { Accounts } from "./access";

export const language = z.enum(["en", "hi", "hinglish", "ta"]);
export const brandPolicy = z.strictObject({
  name: z.string().trim().min(1).max(100),
  tone: z.enum(["neutral", "warm", "formal"]),
  opening: z.enum(["standard", "brief"]).default("standard"),
  languages: z.array(language).min(1).max(4),
  actions: z
    .array(z.enum(["reattempt", "address", "payment-mode", "rto"]))
    .max(4),
  active: z.boolean(),
});
export const pilotBrands = [
  "Wakefit",
  "Plum",
  "boAt",
  "Sugar Cosmetics",
  "Mamaearth",
  "Bewakoof",
  "Lenskart Lite",
  "Bombay Shaving Co",
  "Snitch",
  "The Souled Store",
];
export async function seedBrands(s: Store) {
  await transaction(s.pool, (db) =>
    db.query(
      "INSERT INTO rescue.brands(tenant_id,name) SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING",
      [
        s.tenant,
        process.env.ALLOW_UNBRANDED === "true"
          ? [...pilotBrands, "Default"]
          : pilotBrands,
      ],
    ),
  );
}
export async function editBrand(
  accounts: Accounts,
  session: string,
  input: z.input<typeof brandPolicy>,
  audit = false,
) {
  const policy = checked(brandPolicy, input);
  await transaction(accounts.store.pool, async (db) => {
    const actor = await accounts.operator(db, session);
    if (actor.role !== "administrator") throw new Fault("invalid");
    const changed = await db.query(
      `INSERT INTO rescue.brands(tenant_id,name,tone,languages,actions,active,opening) VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT(tenant_id,name) DO UPDATE SET tone=$3,languages=$4,actions=$5,active=$6,opening=$7 RETURNING id`,
      [
        accounts.store.tenant,
        policy.name,
        policy.tone,
        policy.languages,
        policy.actions,
        policy.active,
        policy.opening,
      ],
    );
    if (audit)
      await db.query(
        "INSERT INTO rescue.desk_audit(tenant_id,operator_id,kind,subject,policy) VALUES($1,$2,'brand',$3,$4)",
        [accounts.store.tenant, actor.id, changed.rows[0].id, policy],
      );
  });
}
export async function policyFor(db: PoolClient, s: Store, id: string) {
  const row = (
    await db.query(
      "SELECT name,tone,languages,actions,active,opening FROM rescue.brands WHERE tenant_id=$1 AND id=$2 FOR SHARE",
      [s.tenant, id],
    )
  ).rows[0];
  return checked(brandPolicy, row);
}
export function explicitStop(text: string) {
  const normalized = text.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (
    /(?:^|[!.,;।]\s*)(?:please\s+)?(?:stop|unsubscribe|opt[ -]?out)(?:$|[!.,;।])|\bstop\b.{0,50}\bband\b|\bband\b.{0,50}\bstop\b|\b(?:stop (?:all )?(?:messages|messaging|texts|contacting)|(?:don't|do not|never) (?:text|message|contact) me|(?:messages?|msg|sms) (?:band (?:karo|kar do)|mat (?:karo|bhejo)))\b|(?:संदेश|मैसेज) (?:बंद|मत)|(?:செய்தி|தகவல்) அனுப்ப வேண்டாம்/iu.test(
      normalized,
    )
  )
    return true;
  return /^(?:stop|unsubscribe|opt[ -]?out|(?:please )?(?:stop (?:messaging|texting|contacting) me|do not (?:message|contact|text) me|don't (?:message|contact|text) me)|मैसेज मत भेजो|संदेश बंद करें|message mat bhejo|செய்தி அனுப்ப வேண்டாம்)$/iu.test(
    text
      .normalize("NFKC")
      .trim()
      .replace(/\s+/g, " ")
      .replace(/[.!।]+$/u, "")
      .trim(),
  );
}
export const content = z.string().trim().min(1).max(4000);
export function safeOutbound(value: string) {
  const text = checked(content, value);
  if (
    /refund|discount|free\s*(delivery|shipping)|guarantee|compensation|upi\s*pin|\botp\b|https?:|रिफंड|छूट|मुफ्त|गारंटी|पैसे वापस|தள்ளுபடி|இலவச|பணம் திரும்ப/i.test(
      text.normalize("NFKC"),
    )
  )
    throw new Fault("invalid");
  return text;
}
export const states = {
  NEW: ["AWAITING_REPLY", "COLLECTING_DETAILS", "ESCALATED", "CLOSED"],
  AWAITING_REPLY: ["COLLECTING_DETAILS", "ESCALATED", "CLOSED"],
  COLLECTING_DETAILS: ["AWAITING_CONFIRMATION", "ESCALATED", "CLOSED"],
  AWAITING_CONFIRMATION: [
    "COLLECTING_DETAILS",
    "EXECUTING_ACTION",
    "ESCALATED",
    "CLOSED",
  ],
  EXECUTING_ACTION: [
    "ACTION_UNCERTAIN",
    "RESOLVED",
    "ESCALATED",
    "COLLECTING_DETAILS",
  ],
  ACTION_UNCERTAIN: ["RESOLVED", "ESCALATED"],
  ESCALATED: ["COLLECTING_DETAILS", "CLOSED"],
  RESOLVED: [],
  CLOSED: [],
  OPTED_OUT: [],
} as const;
export type State = keyof typeof states;
export function terminal(state: State) {
  return states[state].length === 0;
}
export function canResumeAfterSilence(conversation: {
  state: State;
  owner: string;
  escalation: string | null;
  confirmation: string | null;
}) {
  return conversation.state === "ESCALATED" &&
    conversation.owner === "automation" &&
    conversation.escalation === "no_reply" &&
    !conversation.confirmation;
}
export function transition(from: State, to: State) {
  if (to === "OPTED_OUT" && from !== "OPTED_OUT") return;
  if (!(states[from] as readonly State[]).includes(to))
    throw new Fault("conflict");
}
