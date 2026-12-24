import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Store, transaction, event } from "../db/store";
import { Conversations, type CustomerView } from "../conversations/service";
import {
  allowed,
  lock,
  append,
  change,
  suppressed,
} from "../conversations/records";
import {
  explicitStop,
  language,
  safeOutbound,
  policyFor,
} from "../conversations/policy";
import { Handlers } from "../jobs/handlers";
import { getFoundation } from "../config/server";
import { command, Fault, pin, type Action } from "../tms/schemas";
import {
  contextualRefusal,
  extract,
  validDays,
  type Memory,
  type Fields,
} from "../security/gateway";
import { decide, type Provider, type Decision, type Brand } from "./provider";
import { opening, say, type Lang } from "./copy";

type Plan = {
  check?: string;
  text: string;
  interpretedIntent?: Decision["intent"];
  action?: Action;
  state?: "ESCALATED" | "CLOSED";
  escalation?: "customer_request" | "customer_complaint" | "policy_review";
};
export async function plan(
  s: Store,
  b: Brand,
  l: Lang,
  reason: string,
  m: Memory,
  x: ReturnType<typeof extract>,
  d: Decision,
  now: Date,
): Promise<Plan> {
  const answer = (key: Parameters<typeof say>[1]) => ({ text: say(l, key) });
  const desk = (escalation: NonNullable<Plan["escalation"]>): Plan =>
    ({ ...answer("human"), state: "ESCALATED", escalation });
  if (x.paymentCredentials) return answer("paymentPrivacy");
  if (
    (x.sensitive && x.signal !== "prepaid") ||
    x.unsafe ||
    d.intent === "prohibited"
  )
    return answer("redirect");
  if (x.signal === "human") return desk("customer_request");
  if (x.signal === "complaint") return desk("customer_complaint");
  if (d.optOut || d.intent === "opt_out") return answer("clarify");
  if (x.signal === "off_topic") return { ...answer("redirect"), interpretedIntent: "off_topic" };
  if (x.signal === "unclear") return answer("clarify");
  if (x.signal === "abuse" || d.abuse || d.intent === "abuse")
    return { ...answer("close"), state: "CLOSED" };
  const refusalInContext = contextualRefusal(reason, x);
  if (d.intent === "off_topic" && !x.deliveryContext && !x.refs.length && !x.signal && !refusalInContext)
    return answer("redirect");
  if (!b.actions.length) return desk("policy_review");
  if (x.conditional || x.multi) return answer("clarify");
  if (
    x.reject ||
    ((d.intent === "reject" || d.confirmation === "no") &&
      !refusalInContext &&
      !x.date &&
      !x.slot &&
      !x.refs.length)
  ) {
    for (const key of Object.keys(m)) delete m[key as keyof Memory];
    return answer("clarify");
  }
  if (!x.words.length && !x.refs.length && !x.date && !x.slot && !refusalInContext)
    return answer("clarify");
  if (!d.relevant && !x.refs.length && !x.date && !x.slot && !x.signal && !refusalInContext)
    return answer("redirect");
  if (x.signal === "cash_shortfall" && !x.date && !x.slot && !x.refs.length) {
    if (x.ambiguous) return answer("clarify");
    if (reason !== "COD_NOT_READY") return answer("clarify");
    return answer(b.actions.includes("payment-mode") ? "offerPrepaid" : "actionUnavailable");
  }
  if (x.signal === "prepaid" || (d.intent === "prepaid" && !x.date && !x.slot && !x.refs.length && !x.signal)) {
    if (x.signal !== "prepaid" || x.date || x.slot) return answer("clarify");
    if (!x.words.length || x.ambiguous || x.refs.length)
      return answer("clarify");
    if (reason !== "COD_NOT_READY" || !b.actions.includes("payment-mode"))
      return answer("actionUnavailable");
    return {
      ...answer("payment-mode"),
      action: { kind: "payment-mode", body: { mode: "prepaid" } },
    };
  }
  const localRefusal = x.signal === "refuse" || x.signal === "deny";
  if (
    (localRefusal || refusalInContext || (
      ["refuse", "deny"].includes(d.intent) &&
      ["refused", "denied"].includes(d.refusal)
    )) &&
    !x.temporary &&
    !x.date &&
    !x.slot &&
    (x.words.length || refusalInContext) &&
    !x.refs.length
  ) {
    if (!b.actions.includes("rto")) return answer("actionUnavailable");
    const interpretedIntent = (localRefusal ? x.signal : d.intent) === "deny" ? "deny" : "refuse";
    return {
      ...answer("rto"),
      interpretedIntent,
      action: {
        kind: "rto",
        body: {
          reason:
            interpretedIntent === "deny"
              ? "Customer denies ordering"
              : "Customer declined delivery",
        },
      },
    };
  }
  if (x.refs.length)
    m.flow = "address";
  else if (x.date || x.slot)
    m.flow = "reattempt";
  else if (["address", "landmark", "pincode"].includes(d.intent))
    m.flow = "address";
  else if (
    d.intent === "reschedule" ||
    d.refusal === "temporary" ||
    x.temporary
  )
    m.flow = "reattempt";
  if (!m.flow)
    return answer(d.response === "redirect" ? "redirect" : "clarify");
  if (
    m.flow === "reattempt" &&
    !x.date &&
    !x.slot &&
    !x.ambiguous &&
    m.date &&
    m.slot
  ) {
    delete m.date;
    delete m.slot;
    delete m.approximateSlot;
    return answer("clarify");
  }
  if (!b.actions.includes(m.flow)) return answer("actionUnavailable");
  if (m.flow === "address") {
    if (
      !x.refs.length &&
      m.line1 &&
      m.city &&
      m.landmark &&
      m.pincode &&
      d.intent !== "address"
    )
      return answer("clarify");
    Object.assign(m, x.fields);
    const ask = (key: keyof Fields) => {
      m.asked = key;
      delete m[key];
      return answer(key);
    };
    if (m.pincode && !pin.safeParse(m.pincode).success) return ask("pincode");
    if (m.pincode) {
      try {
        if (!(await s.tms.serviceability(m.pincode)).serviceable) {
          delete m.pincode;
          m.asked = "pincode";
          return { ...answer("unsupported"), check: "serviceability_rejected" };
        }
      } catch {
        return {
          ...answer("unavailable"),
          check: "serviceability_unavailable",
        };
      }
    }
    for (const k of ["line1", "landmark", "city", "pincode"] as const)
      if (
        !m[k] ||
        m[k].length > 200 ||
        (k !== "pincode" && !/\p{L}/u.test(m[k]))
      )
        return ask(k);
    const parsed = command.safeParse({
      kind: "address",
      body: {
        line1: m.line1,
        city: m.city,
        landmark: m.landmark,
        pincode: m.pincode,
      },
    });
    if (!parsed.success) return ask("line1");
    delete m.asked;
    return {
      text:
        [m.line1, m.landmark, m.city, m.pincode].join(", ") +
        " — " +
        say(l, "address") +
        " ••••" +
        m.pincode!.slice(-2) +
        "?",
      action: parsed.data,
    };
  }
  delete m.asked;
  const days = validDays(now);
  if (x.ambiguous) {
    delete m.date;
    delete m.slot;
    delete m.approximateSlot;
    return { text: say(l, "date") + " " + days.join(", ") };
  }
  if (x.date) m.date = x.date;
  if (x.slot) {
    m.slot = x.slot;
    m.approximateSlot = x.approximateSlot;
  }
  if (m.date && !days.includes(m.date)) {
    delete m.date;
    return { text: say(l, "invalid") + " " + days.join(", ") };
  }
  if (!m.date) return answer("date");
  if (!m.slot) return answer("slot");
  return {
    text: [
      m.date + " · " + say(l, m.slot),
      m.approximateSlot ? say(l, "approximateSlot") : "",
      say(l, "reattempt"),
    ].filter(Boolean).join(" — "),
    action: {
      kind: "reattempt",
      body: { date: m.date, slot: m.slot, note: "Confirmed in chat" },
    },
  };
}

export class Agent {
  readonly service: Conversations;
  readonly jobs: Handlers;
  constructor(
    readonly store: Store,
    readonly provider?: Provider,
    readonly clock = () => new Date(),
  ) {
    this.service = new Conversations(store, clock);
    this.jobs = new Handlers(
      store,
      clock,
      provider
        ? async (input) => {
            const reminder = input.kind === "reminder";
            const d = await decide(store, input.id, provider, {
              ...input,
              now: clock(),
              state: reminder ? "AWAITING_REPLY" : "NEW",
            });
            if (
              d.intent !== (reminder ? "reminder" : "opening") ||
              !["ask", "explain"].includes(d.response) ||
              d.abuse ||
              d.optOut ||
              d.escalate
            )
              throw new Fault("response");
            return opening(
              language.parse(input.language),
              input.reason,
              input.brand,
              reminder,
              d.response,
            );
          }
        : undefined,
    );
  }
  // Claim only the matching job. A competing worker may already own its lease.
  async complete(
    id: string,
    kind: "outreach" | "action" | "opt_out",
    ref?: string,
  ) {
    const cfg = getFoundation();
    if (!cfg.success) throw new Fault("invalid");
    const s = this.store,
      until = Date.now() + cfg.data.EVAL_JOB_MS;
    let backoff = 40;
    if (kind === "outreach" && this.provider)
      await this.jobs.queue.wakeMessaging(id);
    while (Date.now() < until) {
      const row = await transaction(s.pool, async (db) => {
        const c = await lock(db, s, id);
        if (kind === "outreach") await allowed(db, s, c);
        const j = (
          await db.query(
            `SELECT id,status,expires FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND conversation_id=$2 AND kind=$3 AND correlation IS NOT DISTINCT FROM $4::uuid`,
            [s.tenant, id, kind, ref],
          )
        ).rows[0];
        if (!j) throw new Fault("conflict");
        if (
          kind === "action" &&
          (c.owner === "human" ||
            c.state === "OPTED_OUT" ||
            !c.open ||
            c.confirmation !== ref ||
            (await suppressed(db, s, c.shipment_id, c.contact)) ||
            !(await policyFor(db, s, c.brand_id)).active)
        )
          throw new Fault("conflict");
        if (kind === "opt_out" && j.status === "done") return { text: "" };
        if (
          (kind === "outreach" && c.outreach_at) ||
          (kind === "action" &&
            ["RESOLVED", "ACTION_UNCERTAIN", "ESCALATED"].includes(c.state))
        ) {
          const key = kind === "action" && c.state === "RESOLVED" ? ref : j.id;
          const msg = (
            await db.query(
              "SELECT id,content FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 AND sender='agent' AND request_id=$3",
              [s.tenant, id, key],
            )
          ).rows[0];
          if (!msg) throw new Fault("conflict");
          return {
            text: s.recover(msg.content, "msg:" + id + ":" + msg.id) as string,
          };
        }
        if (["cancelled", "dead", "waiting", "done"].includes(j.status))
          throw new Fault("transient");
        return {
          job: j.id as string,
          running: j.status === "running" && j.expires > this.clock(),
        };
      });
      if (row.text !== undefined) return row.text;
      if (row.running || !(await this.jobs.step(false, row.job))) {
        await delay(backoff);
        backoff = Math.min(800, backoff * 2);
      } else if (kind === "outreach") {
        const status = (
          await s.pool.query(
            "SELECT status FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND id=$2",
            [s.tenant, row.job],
          )
        ).rows[0].status;
        if (status !== "done") throw new Fault("transient");
      }
    }
    throw new Fault("deadline");
  }
  async respond(
    id: string,
    token: string,
    text: string,
    request: string = randomUUID(),
    view?: CustomerView,
  ): Promise<string[]> {
    const s = this.store;
    const turn = await this.service.receive(
      id,
      token,
      request,
      text,
      true,
      view,
    );
    if (!turn) {
      // A duplicate STOP can recover unfinished synchronization without a second receipt.
      if (explicitStop(text)) {
        const sync = await s.pool.query(
          "SELECT correlation FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND conversation_id=$2 AND kind='opt_out' AND status<>'done' LIMIT 1",
          [s.tenant, id],
        );
        if (sync.rowCount)
          await this.complete(id, "opt_out", sync.rows[0].correlation);
      }
      return [];
    }
    if (turn.kind === "action")
      return [await this.complete(id, "action", turn.ref)];
    if (turn.kind === "opt_out") {
      await this.complete(id, "opt_out", turn.ref);
      const receipt = (
        await s.pool.query(
          "SELECT id,content FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 AND request_id=$3 AND sender='agent'",
          [s.tenant, id, request],
        )
      ).rows[0];
      return receipt
        ? [s.recover(receipt.content, "msg:" + id + ":" + receipt.id) as string]
        : [];
    }
    const { c, brand } = turn;
    const memory: Memory = c.collected
      ? (s.recover(c.collected, "memory:" + id) as Memory)
      : {};
    const now = this.clock();
    const local = extract(text, now, memory.asked);
    let lang = c.language ?? c.preferred ?? "en";
    if (!brand.languages.includes(lang)) lang = brand.languages[0];
    if (!this.provider) throw new Fault("transient");
    const d = await decide(s, id, this.provider, {
      kind: "reply",
      language: lang,
      state: c.state,
      reason: c.reason,
      brand,
      now,
      memory,
      previousProposal: turn.previousProposal,
      local,
    });
    if (view?.language && brand.languages.includes(view.language)) lang = view.language;
    else if (local.languageHint && brand.languages.includes(local.languageHint)) lang = local.languageHint;
    else if (brand.languages.includes(d.language)) lang = d.language;
    const result = await plan(s, brand, lang, c.reason, memory, local, d, now);
    return transaction(s.pool, async (db) => {
      const current = await lock(db, s, id, c.version);
      if (
        JSON.stringify(await allowed(db, s, current)) !== JSON.stringify(brand)
      )
        throw new Fault("conflict");
      current.language = lang;
      const check =
        result.action?.kind === "address"
          ? "serviceability_verified"
          : result.check;
      if (check)
        await event(
          db,
          s.tenant,
          current.shipment_id,
          check,
          "conversation:pin:" + id + ":" + request,
          id,
        );
      await event(
        db,
        s.tenant,
        current.shipment_id,
        "interpreted_" + (result.interpretedIntent ?? d.intent),
        "conversation:ai:" + id + ":" + request,
        current.id,
      );
      if (result.state)
        await event(
          db,
          s.tenant,
          current.shipment_id,
          result.state === "CLOSED"
            ? "conversation_closed"
            : "human_escalation",
          "conversation:state:" + id + ":" + request,
          current.id,
        );
      else if (!result.action && result.text && memory.flow)
        await event(
          db,
          s.tenant,
          current.shipment_id,
          "details_requested",
          "conversation:details:" + id + ":" + request,
          current.id,
        );
      await db.query(
        "UPDATE rescue.conversations SET collected=$3 WHERE tenant_id=$1 AND id=$2",
        [s.tenant, id, s.protect(JSON.stringify(memory), "memory:" + id)],
      );
      if (result.text)
        await append(
          db,
          s,
          current,
          "agent",
          request,
          safeOutbound(result.text),
          this.clock(),
        );
      if (result.action)
        await this.service.proposeLocked(db, current, result.action);
      else {
        if (result.state === "ESCALATED") current.escalation = result.escalation ?? "review";
        await change(
          db,
          s,
          current,
          "decision_" + d.intent,
          this.clock(),
          result.state,
        );
      }
      return result.text ? [result.text] : [];
    });
  }
}
