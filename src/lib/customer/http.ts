import "server-only";
import { z } from "zod";
import { Agent } from "../ai/agent";
import { type Store, transaction } from "../db/store";
import { Fault, checked, command } from "../tms/schemas";
import { lock, suppressed } from "../conversations/records";
import {
  canResumeAfterSilence,
  content,
  policyFor,
  explicitStop,
  language,
  terminal,
} from "../conversations/policy";
import { affirmative, validDays, type Memory } from "../security/gateway";
import { fingerprint } from "../conversations/access";
import { shipmentTimeline } from "../conversations/operations";

const key = z.string().regex(/^[\w-]{43}$/);
const proof = z.string().regex(/^[\da-f]{64}$/);
const turn = z.strictObject({
  request: z.uuid(),
  version: z.number().int().nonnegative(),
  proposal: proof.nullable(),
  thread: proof,
  command: z.enum(["text", "confirm", "change", "help", "stop"]),
  text: content.optional(),
  language: language.optional(),
});
export function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
export async function read(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body
  )
    throw new Fault("invalid");
  const reader = req.body.getReader(),
    parts: Uint8Array[] = [];
  let length = 0;
  const timer = setTimeout(() => {
    void reader.cancel().catch(() => {});
  }, 10000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 32768) {
        void reader.cancel().catch(() => {});
        throw new Fault("invalid", 413);
      }
      parts.push(value);
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)),
    );
  } catch (e) {
    if (e instanceof Fault) throw e;
    throw new Fault("invalid");
  } finally {
    clearTimeout(timer);
  }
}
export async function permit(s: Store, bucket: string, limit: number) {
  const r = await s.pool.query(
    `INSERT INTO rescue.evaluator_limits AS l VALUES($1,now(),1)
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN l.started<=now()-interval '1 minute' THEN 1 ELSE l.hits+1 END,
 started=CASE WHEN l.started<=now()-interval '1 minute' THEN now() ELSE l.started END RETURNING hits`,
    ["chat:" + bucket],
  );
  if (r.rows[0].hits > limit) throw new Fault("throttled");
}
export async function snapshot(
  agent: Agent,
  id: string,
  token: string,
  after = 0,
  includeCase = false,
) {
  const s = agent.store;
  return transaction(s.pool, async (db) => {
    await agent.service.accounts.customer(db, id, token);
    const c = await lock(db, s, id);
    const b = await policyFor(db, s, c.brand_id);
    const stopped =
      c.state === "OPTED_OUT" ||
      (await suppressed(db, s, c.shipment_id, c.contact));
    const state = stopped
      ? "OPTED_OUT"
      : (!c.open || !b.active) && !terminal(c.state)
        ? "CLOSED"
        : c.state;
    const active =
      c.owner === "automation" &&
      !terminal(state) &&
      (!["ESCALATED", "EXECUTING_ACTION", "ACTION_UNCERTAIN"].includes(state) ||
        canResumeAfterSilence(c));
    const memory = active && c.collected
      ? s.recover(c.collected, "memory:" + id) as Memory
      : undefined;
    const actions = active ? b.actions.filter((action) =>
      action === "reattempt" ||
      (action === "address" && (c.reason === "ADDRESS_ISSUE" || memory?.flow === "address")) ||
      (action === "payment-mode" && c.reason === "COD_NOT_READY") ||
      (action === "rto" && c.reason === "CUSTOMER_REFUSED"),
    ) : [];
    const rows = (
      await db.query(
        "SELECT id,sender,content,seq,at FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 AND seq>$3 ORDER BY seq LIMIT 101",
        [s.tenant, id, after],
      )
    ).rows;
    const messages = rows
      .slice(0, 100)
      .map((m) => ({
        sender: m.sender,
        text: s.recover(m.content, "msg:" + id + ":" + m.id) as string,
        seq: m.seq as number,
        at: (m.at as Date).toISOString(),
      }));
    const decision =
      c.confirmation && !stopped
        ? (
            await db.query(
              "SELECT kind,status,payload FROM rescue.confirmations WHERE tenant_id=$1 AND conversation_id=$2 AND id=$3",
              [s.tenant, id, c.confirmation],
            )
          ).rows[0]
        : null;
    const proposalProof =
      state === "AWAITING_CONFIRMATION" && c.confirmation && active
        ? s.digest("review:" + c.confirmation)
        : null;
    const proposal =
      proposalProof &&
      decision?.status === "proposed" &&
      b.actions.some((action) => action === decision.kind) &&
      (decision.kind !== "payment-mode" || c.reason === "COD_NOT_READY")
        ? {
            proof: proposalProof,
            action: checked(
              command,
              s.recover(decision.payload, "proposal:" + c.confirmation),
            ),
          }
        : null;
    const preferred = c.language ?? c.preferred ?? "en";
    const awaitingPayment = state === "RESOLVED" && decision?.kind === "payment-mode"
      ? !!(await db.query(
          `SELECT 1 FROM rescue.action_ledger a JOIN rescue.shipment_events e
           ON (e.tenant_id,e.shipment_id,e.correlation)=(a.tenant_id,a.shipment_id,a.id)
           WHERE a.tenant_id=$1 AND a.conversation_id=$2 AND a.confirmation=$3
           AND a.state='SUCCEEDED' AND e.kind='payment_awaiting'`,
          [s.tenant, id, c.confirmation],
        )).rowCount
      : false;
    return {
      messages,
      more: rows.length > 100,
      version: c.version,
      thread: s.digest("chat:" + id),
      state,
      review: state === "ESCALATED"
        ? c.escalation === "no_reply"
          ? "noReply"
          : c.escalation === "customer_request"
            ? "helpRequested"
            : "supportReview"
        : null,
      canAskForHelp: active,
      operator: c.owner === "human",
      brand: b.name === "Default" ? null : b.name,
      reference: c.awb.length > 4 ? "•••• " + c.awb.slice(-4) : "••••",
      reason: c.reason,
      language: b.languages.includes(preferred) ? preferred : b.languages[0],
      languages: b.languages,
      actions,
      days: validDays(agent.clock()),
      proposal,
      proposalProof,
      awaitingPayment,
      outcome:
        state === "RESOLVED" && decision?.status === "accepted"
          ? (decision.kind as string)
          : null,
      ...(includeCase ? { sandboxCase: {
        reference: c.awb,
        events: (await shipmentTimeline(db, s.tenant, c.awb, 0, 60))
          .map(({ kind, at }) => ({ kind: String(kind), at: at as Date })),
      } } : {}),
    };
  });
}
export type View = Awaited<ReturnType<typeof snapshot>> & {
  simulation: boolean;
};
export async function customer(
  req: Request,
  agent: Agent,
  origin: string,
  simulation = false,
  includeCase = false,
) {
  try {
    const s = agent.store,
      accounts = agent.service.accounts;
    const secure = origin.startsWith("https://");
    if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
      return reply({}, 403);
    if (
      req.headers.get("x-rescue-chat") !== "1" ||
      (req.method === "POST" && req.headers.get("origin") !== origin)
    )
      return reply({}, 403);
    const name = secure ? "__Host-rf" : "rf-local";
    const data = req.method === "POST" ? await read(req) : null;
    if (data?.invite !== undefined) {
      await permit(s, "exchange", 300);
      const { invite } = checked(z.strictObject({ invite: key }), data);
      const raw = await accounts.exchange(invite);
      const id = await accounts.scoped(accounts.sessionToken(raw));
      const res = reply({ ok: true, thread: s.digest("chat:" + id) });
      res.headers.set(
        "Set-Cookie",
        name +
          "=" +
          raw +
          "; Path=/; Max-Age=3600; SameSite=Strict; HttpOnly" +
          (secure ? "; Secure" : ""),
      );
      return res;
    }
    const raw = req.headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((x) => x.startsWith(name + "="))
      ?.slice(name.length + 1);
    if (!key.safeParse(raw).success || !raw) throw new Fault("auth");
    const token = accounts.sessionToken(raw),
      id = await accounts.scoped(token);
    const thread = s.digest("chat:" + id);
    if (
      req.headers.get("x-chat-scope") &&
      req.headers.get("x-chat-scope") !== thread
    )
      throw new Fault("auth");
    if (req.method === "POST") {
      const t = checked(turn, data);
      if (t.thread !== thread) throw new Fault("auth");
      const text =
        t.command === "text"
          ? checked(content, t.text)
          : {
              confirm: t.text && affirmative(t.text) ? t.text : "Yes",
              change: t.text ?? "Change details",
              help: t.text ?? "Talk to a person",
              stop: t.text && explicitStop(t.text) ? t.text : "STOP",
            }[t.command];
      if (!explicitStop(text))
        await permit(s, "send:" + fingerprint(token), 24);
      await agent.respond(id, token, text, t.request, {
        version: t.version,
        proposal: t.proposal,
        language: t.language,
        command:
          t.command === "text" || t.command === "stop" ? undefined : t.command,
      });
    } else await permit(s, "read:" + fingerprint(token), 100);
    const after = checked(
      z.coerce.number().int().min(0).max(2147483647),
      new URL(req.url).searchParams.get("after") ?? 0,
    );
    return reply({ ...(await snapshot(agent, id, token, after, includeCase)), simulation });
  } catch (e) {
    return reply(
      {},
      e instanceof Fault
        ? e.code === "auth"
          ? 401
          : e.code === "conflict"
            ? 409
            : e.code === "invalid"
              ? (e.status ?? 400)
              : e.code === "throttled"
                ? 429
                : 503
        : 503,
    );
  }
}
