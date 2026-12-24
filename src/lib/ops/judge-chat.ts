import "server-only";
import { Pool } from "pg";
import { z } from "zod";
import { Agent } from "../ai/agent";
import { configured } from "../ai/provider";
import { databaseOptions, hostedDemo, runtimeConfig } from "../config/runtime";
import { customer, permit, read, reply, snapshot } from "../customer/http";
import { fingerprint } from "../conversations/access";
import { generate } from "../conversations/invitations";
import { initialize, lock } from "../conversations/records";
import { brandPolicy, content, explicitStop } from "../conversations/policy";
import { openDatabase, Store, transaction } from "../db/store";
import { Tms } from "../tms/client";
import { Fault } from "../tms/schemas";
import { judgeTransport } from "../tms/synthetic";
import { filter, listing } from "./queries";
import { approvedPilot, officialClient, officialMarker, officialReference, provisionOfficialShipment, verifyApprovedPilot } from "./judge-official";

const fixtureKey = "rescueflow-judge-session-fixtures-v1";
const pilotMarker = officialMarker + "pilot-";
const fixtureReference = /^judge-[a-f0-9]{32}$/;
const fixtureTransport = new Tms(fixtureKey, { reserve: async () => 0, pause: async () => {} }, judgeTransport);
let pool: Pool | undefined;
let bound: Promise<Store> | undefined;

async function judgeStore() {
  if (!hostedDemo(process.env)) throw new Fault("auth");
  runtimeConfig(process.env);
  const url = new URL(process.env.JUDGE_CHAT_DATABASE_URL ?? "");
  if (url.hostname !== new URL(process.env.DATABASE_URL!).hostname ||
    url.pathname !== "/rf_judge" || url.username !== "rf_judge_chat") throw new Fault("auth");
  if (!pool) {
    pool = new Pool({ ...databaseOptions(url.href, process.env, true), max: 2 });
    pool.on("error", () => {});
  }
  bound ??= Store.bindJudgeSessions(pool, fixtureTransport,
    process.env.APP_ENCRYPTION_KEY!).catch((error) => { bound = undefined; throw error; });
  return bound;
}

const start = z.strictObject({
  request: z.uuid(), record: z.uuid(), sandboxAwb: z.never().optional(),
});
const officialStart = start.extend({ sandboxAwb: z.string().regex(officialReference) });

async function judgeContext(req: Request, store: Store) {
  const raw = req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-rf=([\w-]{43})(?:;|$)/)?.[1];
  if (!raw) return;
  const agent = new Agent(store, configured());
  const token = agent.service.accounts.sessionToken(raw);
  const id = await agent.service.accounts.scoped(token);
  const { rows: [link] } = await store.pool.query<{
    source_ndr: string; source_awb: string; awb: string; official: boolean; pilot: boolean;
    actions: z.infer<typeof brandPolicy>["actions"];
  }>(
    `SELECT j.source_ndr,j.source_awb,h.awb,starts_with(n.external_id,$3) official,
       starts_with(n.external_id,$4) pilot,
       CASE WHEN b.active THEN b.actions ELSE ARRAY[]::text[] END actions
     FROM rescue.judge_shipment_sessions j
     JOIN rescue.conversations c ON (c.tenant_id,c.id)=(j.tenant_id,j.conversation_id)
     JOIN rescue.ndrs n ON (n.tenant_id,n.id)=(c.tenant_id,c.ndr_id)
     JOIN rescue.shipments h ON (h.tenant_id,h.id)=(c.tenant_id,c.shipment_id)
     JOIN rescue.brands b ON (b.tenant_id,b.id)=(c.tenant_id,c.brand_id)
     WHERE j.tenant_id=$1 AND j.conversation_id=$2`, [store.tenant, id, officialMarker, pilotMarker]);
  if (link?.official && !officialReference.test(link.awb)) throw new Fault("invalid");
  if (link && (link.official || fixtureReference.test(link.awb))) return { id, token, agent, link };
}

async function judgeInvitation(store: Store, body: unknown) {
  const input = z.strictObject({ invite: z.string().regex(/^[\w-]{43}$/) }).safeParse(body);
  if (!input.success) return false;
  return !!(await store.pool.query(
    `SELECT 1 FROM rescue.customer_tokens t
     JOIN rescue.judge_shipment_sessions j ON (j.tenant_id,j.conversation_id)=(t.tenant_id,t.conversation_id)
     JOIN rescue.conversations c ON (c.tenant_id,c.id)=(j.tenant_id,j.conversation_id)
     JOIN rescue.ndrs n ON (n.tenant_id,n.id)=(c.tenant_id,c.ndr_id)
     WHERE t.tenant_id=$1 AND t.digest=$2 AND t.revoked_at IS NULL
       AND t.expires>clock_timestamp() AND (starts_with(n.external_id,$3) OR n.external_id ~ $4)`,
    [store.tenant, fingerprint(input.data.invite), officialMarker, fixtureReference.source],
  )).rowCount;
}

export async function judgeShipmentUpdate(request: Request) {
  if (!request.headers.get("cookie")) return;
  try {
    const store = await judgeStore();
    const context = await judgeContext(request, store);
    if (!context) return;
    const view = await snapshot(context.agent, context.id, context.token, 0, true);
    const { rows: [linked] } = await store.pool.query(`SELECT ndr_id FROM rescue.conversations
      WHERE tenant_id=$1 AND id=$2`, [store.tenant, context.id]);
    if (!linked) return;
    const { rows: [row] } = await store.pool.query(listing(store.tenant, "00000000-0000-0000-0000-000000000000",
      filter.parse({}), linked.ndr_id));
    if (!row) return;
    return {
      source: context.link.source_ndr, reference: context.link.source_awb,
      official: context.link.official,
      officialAction: context.link.official && row.execution === "SUCCEEDED" ? row.action as string : null,
      state: row.state as string, status: row.status as string,
      resolution: row.resolved_at && !context.link.official ? "Simulated" : row.resolution as string,
      action: row.action as string | null, execution: row.execution as string | null,
      owner: row.owner as string, language: row.language as string,
      proposal: row.proposal as string | null, confirmation: row.confirmation as string | null,
      issue: row.issue as string | null, terminal: row.terminal as string | null,
      escalation: row.escalation as string | null, activity: row.activity as Date,
      lastCheck: row.last_check as string | null, paymentStatus: row.payment_status as string | null,
      outreach: row.outreach_at ? 1 : 0, contacted: row.replied_at ? 1 : 0, resolved: row.resolved_at ? 1 : 0,
      events: view.sandboxCase?.events ?? [], messages: view.messages,
    };
  } catch (error) {
    if (error instanceof Fault && ["auth", "invalid"].includes(error.code)) return;
    throw error;
  }
}

export async function startJudgeChat(req: Request, official = false) {
  let stage = "request";
  try {
    const input = (official ? officialStart : start).safeParse(await read(req));
    if (!input.success) return reply({ error: "invalid" }, 400);
    const { record, request, sandboxAwb } = input.data;
    const s = await judgeStore();
    if (!official) {
      const current = await judgeContext(req, s).catch((error) => {
        if (!(error instanceof Fault && error.code === "auth")) throw error;
      });
      if (current?.link.source_ndr === record) return reply({ link: "/chat" }, 200);
    }
    stage = "source";
    const { rows: [source] } = await openDatabase().query(`SELECT h.awb,n.reason,n.brand,n.preferred,
      n.external_id,n.status,c.state,c.owner,c.escalation,
      b.tone,b.opening,b.actions,b.languages,b.active FROM rescue.ndrs n
      JOIN rescue.shipments h ON (h.tenant_id,h.id)=(n.tenant_id,n.shipment_id)
      LEFT JOIN rescue.brands b ON b.tenant_id=n.tenant_id AND b.name=n.brand
      LEFT JOIN rescue.conversations c ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id)
      WHERE n.tenant_id=$1 AND n.id=$2 AND h.awb ~ '^DLV[A-Z0-9]{6,24}$'
        AND n.external_id IN ('pilot-'||h.awb,'check-'||h.awb)`, [process.env.EVALUATION_TENANT_ID, record]);
    if (!source || source.active === false || (official && (!source.brand || !source.actions?.length)))
      return reply({ error: "shipment_unavailable" }, 404);
    stage = "scope";
    stage = "limit";
    await permit(s, "judge-start", 30);
    const pilot = sandboxAwb === source.awb && approvedPilot(record, source.awb);
    if (sandboxAwb === source.awb && !pilot) return reply({ error: "historical_shipment" }, 409);
    if (pilot && (source.external_id !== "pilot-" + source.awb || source.status !== "open" ||
      source.state !== "ESCALATED" || source.owner !== "automation" || source.escalation !== "no_reply" ||
      !source.actions.includes("reattempt"))) return reply({ error: "pilot_shipment_unavailable" }, 409);
    const identity = pilot ? `official-pilot:${record}` : `judge-shipment:${record}:${request}` + (sandboxAwb ? ":" + sandboxAwb : "");
    const external = (pilot ? pilotMarker : official ? officialMarker : "judge-") + s.digest(identity).slice(0, 32);
    const remote = pilot ? await verifyApprovedPilot(s, record, { reason: source.reason, awb: source.awb })
      : sandboxAwb ? await provisionOfficialShipment(s, { reason: source.reason, awb: sandboxAwb }) : undefined;
    if (official && !remote) return reply({ error: "sandbox_contact_suppressed" }, 409);
    if (remote && remote.brand !== source.brand) return reply({ error: "sandbox_brand_mismatch" }, 409);
    if (remote && !pilot && (await openDatabase().query(
      "SELECT 1 FROM rescue.shipments WHERE tenant_id=$1 AND awb=$2",
      [process.env.EVALUATION_TENANT_ID, remote.awb],
    )).rowCount) return reply({ error: "historical_shipment" }, 409);
    const brand = pilot ? source.brand + " sandbox verification" : source.brand ?? "Default";
    const now = new Date();
    stage = "shipment";
    const id = await transaction(s.pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(824014)");
      const existing = (await db.query("SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2", [s.tenant, external])).rows[0];
      if (existing) return existing.id as string;
      const count = await db.query(`SELECT count(*)::int AS total FROM rescue.ndrs
        WHERE tenant_id=$1 AND discovered_at > now()-interval '1 day'`, [s.tenant]);
      if (count.rows[0].total >= 100) throw new Fault("throttled");
      await db.query(`INSERT INTO rescue.brands(tenant_id,name,tone,opening,actions,languages)
        VALUES($1,$2,coalesce($3,'neutral'),coalesce($4,'standard'),coalesce($5,ARRAY[]::text[]),coalesce($6,ARRAY['en']))
        ON CONFLICT DO NOTHING`, [s.tenant, brand, source.tone, source.opening, pilot ? ["reattempt"] : source.actions, source.languages]);
      const shipment = (await db.query(`INSERT INTO rescue.shipments(tenant_id,awb,contact) VALUES($1,$2,$3) RETURNING id`,
        [s.tenant, remote?.awb ?? external, remote?.contact ?? s.digest("judge-contact:" + external)])).rows[0];
      return (await db.query(`INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,reason,status,brand,preferred)
        VALUES($1,$2,$3,$4,'open',$5,$6) RETURNING id`, [s.tenant, shipment.id, external, source.reason,
        pilot ? brand : source.brand, remote?.preferred ?? source.preferred])).rows[0].id as string;
    });
    stage = "conversation";
    const conversation = await initialize(s, id, now, false);
    if (!conversation) throw new Fault("storage");
    await s.pool.query(`INSERT INTO rescue.judge_shipment_sessions(tenant_id,conversation_id,source_ndr,source_awb)
      VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [s.tenant, conversation, record, source.awb]);
    stage = "outreach";
    const outreach = (await s.pool.query(`SELECT id FROM rescue.scheduled_jobs
      WHERE tenant_id=$1 AND conversation_id=$2 AND kind='outreach' AND status='ready'`, [s.tenant, conversation])).rows[0];
    if (outreach) await new Agent(s, configured()).jobs.step(false, outreach.id);
    stage = "invitation";
    const invite = await transaction(s.pool, async (db) => generate(db, s, await lock(db, s, conversation)));
    return reply({ link: "/chat#" + invite }, 201);
  } catch (error) {
    if (!(error instanceof Fault && error.code === "throttled")) {
      const code = (error as { cause?: { code?: string }; code?: string })?.cause?.code ??
        (error as { code?: string })?.code;
      console.warn("Judge shipment chat unavailable", stage, code && /^[a-z0-9_]{1,30}$/i.test(code) ? code : "unknown");
    }
    return reply({ error: error instanceof Fault && error.code === "throttled" ? "rate_limited" : "chat_unavailable" },
      error instanceof Fault && error.code === "throttled" ? 429 : 503);
  }
}

export async function runJudgeChat(req: Request) {
  try {
    const s = await judgeStore();
    const context = await judgeContext(req, s).catch((error) => {
      if (error instanceof Fault && error.code === "auth") return;
      throw error;
    });
    const body = req.method === "POST" ? await read(req.clone()) : null;
    const exchanging = body?.invite !== undefined;
    if (exchanging ? !(await judgeInvitation(s, body)) : !context) return reply({}, 401);
    if (context?.link.pilot && body && !exchanging &&
      !approvedPilot(context.link.source_ndr, context.link.awb) &&
      body.command !== "stop" && !(typeof body.text === "string" && explicitStop(body.text))) return reply({}, 403);
    const activeStore = context?.link.official
      ? await Store.bindJudgeSessions(s.pool, fixtureTransport, process.env.APP_ENCRYPTION_KEY!, officialClient(s, context.link))
      : s;
    const response = await customer(req, new Agent(activeStore, configured()), process.env.APP_BASE_URL!, !context?.link.official, true);
    if (!response.ok || response.headers.has("set-cookie")) return response;
    if (!context) return reply({}, 401);
    const view = await response.json();
    view.reference = context.link.official ? context.link.awb : context.link.source_awb;
    view.officialTms = context.link.official;
    if (view.sandboxCase) view.sandboxCase.reference = view.reference;
    return reply(view);
  } catch {
    return reply({}, 503);
  }
}

const handoff = z.strictObject({
  command: z.enum(["takeover", "message", "release"]), version: z.number().int().nonnegative(),
  request: z.uuid(), thread: z.string().regex(/^[a-f0-9]{64}$/), text: content.optional(),
});
let operator: { token: Promise<string>; expires: number } | undefined;

export async function judgeHandoff(req: Request) {
  try {
    const input = handoff.safeParse(await read(req));
    if (!input.success) return reply({}, 400);
    const raw = req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-rf=([\w-]{43})(?:;|$)/)?.[1];
    if (!raw) return reply({}, 401);
    const s = await judgeStore();
    const context = await judgeContext(req, s);
    if (!context) return reply({}, 401);
    const service = context.agent.service;
    const { id, token: customer } = context;
    if (input.data.thread !== s.digest("chat:" + id)) return reply({}, 403);
    await permit(s, "judge-operator:" + s.digest(id), 20);
    const allowed = await transaction(s.pool, async (db) => {
      await service.accounts.customer(db, id, customer);
      const c = await lock(db, s, id);
      return input.data.command === "takeover" ? c.state === "ESCALATED" && c.owner === "automation" : c.owner === "human";
    });
    if (!allowed) return reply({}, 403);
    if (!operator || operator.expires <= Date.now()) operator = {
      token: service.accounts.issueSandboxOperator().catch((error) => { operator = undefined; throw error; }),
      expires: Date.now() + 50 * 60 * 1000,
    };
    const session = await operator.token;
    const { command, version, request, text } = input.data;
    if (command === "takeover") await service.takeover(id, session, version, "Judge sandbox handoff");
    if (command === "release") await service.release(id, session, version);
    if (command === "message") {
      if (!text) return reply({}, 400);
      await service.human(id, session, request, text, version);
    }
    return reply({ ok: true });
  } catch (error) {
    return reply({}, error instanceof Fault ?
      error.code === "auth" ? 401 : error.code === "conflict" ? 409 : error.code === "throttled" ? 429 : 400 : 503);
  }
}
