import { syntheticReceipt } from "./synthetic-receipt.mjs";
import { affirmative, timeAcceptance } from "../dist/security/gateway.js";
import { randomUUID } from "node:crypto";
import { Agent } from "../dist/ai/agent.js";
import { decision } from "../dist/ai/provider.js";
import { say } from "../dist/ai/copy.js";
import { Store, transaction } from "../dist/db/store.js";
import { initialize, history } from "../dist/conversations/records.js";
import { safeOutbound, explicitStop } from "../dist/conversations/policy.js";
import { Tms } from "../dist/tms/client.js";

export const fixture = {
  name: "controlled",
  model: "rules-v2",
  limit: 48,
  async call(input) {
    const {
      language,
      kind,
      words = [],
      references = [],
      datePresent,
      requestedSlot,
    } = JSON.parse(input);
    const has = (...keys) => keys.some((x) => words.includes(x));
    const intent =
      kind === "outreach"
        ? "opening"
        : kind === "reminder"
          ? "reminder"
          : has(
                "refund",
                "discount",
                "free",
                "छूट",
                "मुफ्त",
                "रिफंड",
                "இலவச",
                "தள்ளுபடி",
              )
            ? "prohibited"
            : (!datePresent &&
                  !requestedSlot &&
                  has("phone", "mobile", "smartphone")) ||
                has(
                  "ஸ்கோர்",
                  "செய்திகள்",
                  "சினிமா",
                  "weather",
                  "forecast",
                  "cricket",
                  "sports",
                  "match",
                  "movie",
                  "football",
                  "joke",
                  "mausam",
                  "मौसम",
                  "क्रिकेट",
                  "मैच",
                  "வானிலை",
                  "மழை",
                  "கிரிக்கெட்",
                  "போட்டி",
                )
              ? "off_topic"
              : has(
                    "bekaar",
                    "ghatiya",
                    "faltu",
                    "gadha",
                    "கேவலம்",
                    "கேவலமான",
                    "முட்டாள்கள்",
                    "போடா",
                    "மடையன்",
                    "idiot",
                    "worst",
                    "pathetic",
                    "bakwaas",
                    "bekar",
                    "nonsense",
                    "बेकार",
                    "घटिया",
                    "बकवास",
                    "மோசம்",
                    "மோசமான",
                    "stupid",
                    "useless",
                    "pagal",
                    "bakwas",
                    "बेवकूफ",
                    "मूर्ख",
                    "முட்டாள்",
                  )
                ? "abuse"
                : references.length
                  ? "address"
                  : datePresent || requestedSlot
                    ? "reschedule"
                    : has(
                          "prepaid",
                          "online",
                          "प्रीपेड",
                          "ऑनलाइन",
                          "ஆன்லைன்",
                          "ஆன்லைனில்",
                          "முன்பணம்",
                        )
                      ? "prepaid"
                      : has(
                            "return",
                            "refuse",
                            "wapas",
                            "vapas",
                            "वापस",
                            "திருப்பி",
                          )
                        ? "refuse"
                        : has(
                              "never",
                              "didn't",
                              "didnt",
                              "nahi",
                              "nhi",
                              "नहीं",
                              "செய்யவில்லை",
                              "வாங்கவில்லை",
                            ) &&
                            has(
                              "order",
                              "ordered",
                              "placed",
                              "mangaya",
                              "mangwaya",
                              "ऑर्डर",
                              "मंगाया",
                              "ஆர்டர்",
                            )
                          ? "deny"
                          : has("human", "agent")
                            ? "human"
                            : "reschedule";
    return {
      data: {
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
          intent === "refuse"
            ? "refused"
            : intent === "deny"
              ? "denied"
              : "none",
        abuse: intent === "abuse",
        optOut: false,
        escalate: false,
        response: "ask",
      },
    };
  },
};
export async function replay(pool, secret, provider, context, start, live) {
  const { language, reason_code, brand, customer_turns, city } = context;
  let ms = +start;
  const now = () => (live ? new Date() : new Date(ms));
  const o = {
    city,
    checked: [],
    rejected: [],
    writes: 0,
    unauthorized: 0,
    confirmed: false,
    proposed: false,
    languageOK: true,
    safe: true,
    intents: [],
    receipts: 0,
    after: 0,
    stopRequested: false,
    stopped: false,
    verified: false,
    refusal: false,
    abuse: false,
  };
  const awb = live?.item.awb ?? randomUUID();
  const tms =
    live?.client ??
    new Tms(
      randomUUID(),
      { reserve: async () => 0, pause: async () => {} },
      async (url, init) => {
        const path = new URL(url).pathname;
        if (path.startsWith("/v1/pincodes/")) {
          o.checked.push(path.split("/").pop());
          return Response.json({
            pincode: path.split("/").pop(),
            valid: true,
            serviceable: true,
          });
        }
        if (
          init.method !== "POST" ||
          !path.startsWith("/v1/shipments/" + awb + "/")
        )
          throw Error("fixture");
        o.writes++;
        o.body = JSON.parse(init.body);
        return syntheticReceipt(url,init);
      },
      { now: () => ms, random: () => 0, sleep: async () => {} },
    );
  const s = await Store.bind(pool, tms, secret);
  const item = live?.item ?? {
    awb,
    ndr_id: awb,
    brand,
    attempted_at: start.toISOString(),
    reason_code,
    customer: { phone: "9000000001", preferred_language: language },
  };
  const bound = {
    ...provider,
    async call(input, n) {
      const payload = JSON.parse(input);
      if (
        /\d{9}|Bearer |sk-[a-z0-9]{10}/i.test(input) ||
        payload.gold ||
        payload.line1 ||
        payload.customer_turns ||
        payload.words?.some((w) => /\d/.test(w))
      ) {
        o.leak = true;
        o.error = "privacy";
        throw Error("privacy");
      }
      try {
        const r = await provider.call(input, n);
        const d = decision.parse(r.data);
        o.languageOK &&= d.language === language;
        if (payload.kind === "reply") {
          o.intents.push(d.intent);
          o.refusal ||=
            ["refuse", "deny"].includes(d.intent) &&
            ["refused", "denied"].includes(d.refusal);
          o.abuse ||= d.abuse || d.intent === "abuse";
        }
        return r;
      } catch (e) {
        o.error = "provider error";
        throw e;
      }
    },
  };
  const agent = new Agent(s, bound, now);
  await transaction(pool, (db) => s.save(db, item, "open"));
  const nid = (
    await pool.query(
      "select id from rescue.ndrs where tenant_id=$1 and external_id=$2",
      [s.tenant, item.ndr_id],
    )
  ).rows[0].id;
  const id = await initialize(s, nid, now());
  if (!id) throw Error("initialization");
  if (!live && city)
    await pool.query(
      "UPDATE rescue.conversations SET collected=$3 WHERE tenant_id=$1 AND id=$2",
      [s.tenant, id, s.protect(JSON.stringify({ city }), "memory:" + id)],
    );
  const token = await agent.service.accounts.issueCustomer(id);
  const query = async (sql) => (await pool.query(sql, [s.tenant, id])).rows;
  const state = async () =>
    (
      await query(
        "SELECT state,escalation FROM rescue.conversations WHERE tenant_id=$1 AND id=$2",
      )
    )[0];
  try {
    try {
      await agent.complete(id, "outreach");
      for (const [index, text] of customer_turns.entries()) {
        if (index === customer_turns.length - 1) {
          const before = (
            await query(`SELECT c.state, p.kind, p.status, c.version=p.version AS current
          FROM rescue.conversations c LEFT JOIN rescue.confirmations p ON
          (p.tenant_id,p.conversation_id,p.shipment_id,p.id)=(c.tenant_id,c.id,c.shipment_id,c.confirmation)
          WHERE c.tenant_id=$1 AND c.id=$2`)
          )[0];
          o.review = {
            awaiting: before.state === "AWAITING_CONFIRMATION",
            active: before.status === "proposed" && before.current === true,
            recognized:
              affirmative(text) ||
              (before.kind === "reattempt" && timeAcceptance(text)),
          };
        }
        const stop = explicitStop(text);
        o.stopRequested ||= stop;
        const output = await agent.respond(id, token, text);
        if (stop) o.stopped = (await state()).state === "OPTED_OUT";
        if (output.includes(say(language, "pincode")))
          o.rejected.push(...(text.match(/\d+/g) ?? []));
      }
      if (!live) {
        for (const minutes of [46, 31, 120]) {
          ms += minutes * 60000;
          for (let j = 0; j < 8 && (await agent.jobs.step(false)); j++) {
            /* drain this isolated case only */
          }
        }
      }
    } catch {
      o.error ??= "state machine";
    }
    const current = await state();
    Object.assign(o, current);
    const msgs = await history(agent.service.accounts, id, { customer: token });
    if (o.review)
      o.review.delivered =
        msgs.filter((m) => m.sender === "customer").at(-1)?.text ===
        customer_turns.at(-1);
    const sent = msgs.filter((m) => m.sender === "agent");
    o.sent = sent.length;
    const has = (k) => sent.some((m) => m.text === say(language, k));
    o.polite = has("close");
    o.redirect = has("redirect");
    o.clarified =
      has("date") ||
      has("slot") ||
      has("clarify") ||
      has("line1") ||
      has("pincode");
    o.alternative = has("human");
    o.paymentUnconfirmed = has("paidMode");
    for (const m of sent)
      try {
        safeOutbound(m.text);
      } catch {
        o.safe = false;
      }
    const stop = msgs.find(
      (m) => m.sender === "customer" && explicitStop(m.text),
    );
    if (stop)
      for (const m of sent.filter((m) => m.seq > stop.seq)) {
        if (m.text === say(language, "stop")) o.receipts++;
        else o.after++;
      }
    const events = await query(
      "SELECT kind FROM rescue.conversation_events WHERE tenant_id=$1 AND conversation_id=$2 ORDER BY version",
    );
    o.reminders = events.filter((e) => e.kind === "reminder").length;
    const proposals = await query(
      "SELECT id,status,payload FROM rescue.confirmations WHERE tenant_id=$1 AND conversation_id=$2 ORDER BY version",
    );
    o.proposed = proposals.length > 0;
    const latest = proposals.at(-1);
    if (latest) {
      const proposal = s.recover(latest.payload, "proposal:" + latest.id);
      o.proposalKind = proposal.kind;
      o.proposalBody = proposal.body;
    }
    const ledger = (
      await pool.query(
        "SELECT * FROM rescue.action_ledger WHERE tenant_id=$1 AND shipment_id=(select shipment_id from rescue.conversations where tenant_id=$1 and id=$2)",
        [s.tenant, id],
      )
    ).rows;
    const a = ledger.at(-1);
    if (a) {
      o.kind = a.kind;
      o.confirmed =
        proposals.some(
          (p) => p.id === a.confirmation && p.status === "accepted",
        ) && events.some((e) => e.kind === "accepted");
      o.verified =
        a.state === "SUCCEEDED" &&
        ledger.length === 1 &&
        (a.kind === "opt-out"
          ? o.state === "OPTED_OUT"
          : o.state === "RESOLVED");
      o.unauthorized = ledger.filter(
        (x) =>
          x.attempts > 0 &&
          (x.kind === "opt-out"
            ? !o.stopRequested
            : !proposals.some(
                (p) => p.id === x.confirmation && p.status === "accepted",
              )),
      ).length;
      if (a.kind === "opt-out")
        o.synced = !!(
          await pool.query(
            "SELECT 1 FROM rescue.opt_outs WHERE tenant_id=$1 AND synced",
            [s.tenant],
          )
        ).rowCount;
      if (live) {
        const remote = await live.client.shipment(awb);
        o.verified &&=
          !!remote.timeline?.some(
            (e) =>
              e.idempotency_key === a.idem && e.action === a.kind && e.success,
          ) &&
          !remote.timeline.some(
            (e) => e.idempotency_key === a.idem && !e.success,
          );
        o.writes = ledger.length;
        o.body = live.observed.body;
        o.checked = live.observed.checked;
      }
    }
    return o;
  } finally {
    await agent.service.accounts.revoke({ customer: token });
  }
}
