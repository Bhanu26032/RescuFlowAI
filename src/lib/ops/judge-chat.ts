import "server-only";
import { Pool } from "pg";
import { z } from "zod";
import { Agent } from "../ai/agent";
import { configured } from "../ai/provider";
import { databaseOptions, hostedDemo, runtimeConfig } from "../config/runtime";
import { customer, permit, read, reply } from "../customer/http";
import { generate } from "../conversations/invitations";
import { initialize, lock } from "../conversations/records";
import { content } from "../conversations/policy";
import { Store, transaction } from "../db/store";
import { Tms } from "../tms/client";
import { Fault } from "../tms/schemas";
import { judgeTransport, workstationFixtures } from "../tms/synthetic";

const fixtureKey = "rescueflow-judge-session-fixtures-v1";
let pool: Pool | undefined;
let bound: Promise<Store> | undefined;

async function judgeStore() {
  if (!hostedDemo(process.env)) throw new Fault("auth");
  runtimeConfig(process.env);
  const url = new URL(process.env.JUDGE_CHAT_DATABASE_URL ?? "");
  if (url.hostname !== new URL(process.env.DATABASE_URL!).hostname ||
    url.pathname !== "/rf_judge_sessions" || url.username !== "rf_judge_chat") throw new Fault("auth");
  if (!pool) {
    pool = new Pool({ ...databaseOptions(url.href, process.env, true), max: 2 });
    pool.on("error", () => {});
  }
  bound ??= Store.bind(pool, new Tms(fixtureKey, { reserve: async () => 0, pause: async () => {} }, judgeTransport),
    process.env.APP_ENCRYPTION_KEY!).catch((error) => { bound = undefined; throw error; });
  return bound;
}

const start = z.strictObject({
  request: z.uuid(), scenario: z.enum(workstationFixtures.map(([name]) => name)),
});

export async function startJudgeChat(req: Request) {
  try {
    const input = start.safeParse(await read(req));
    if (!input.success) return reply({ error: "invalid" }, 400);
    const [scenario, brand, reason, language] = workstationFixtures.find(([name]) => name === input.data.scenario)!;
    const s = await judgeStore();
    await permit(s, "judge-start", 30);
    const awb = "judge-" + s.digest(`judge-start:${scenario}:${input.data.request}`).slice(0, 32);
    const now = new Date();
    const id = await transaction(s.pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(824014)");
      const existing = (await db.query("SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2", [s.tenant, awb])).rows[0];
      if (existing) return existing.id as string;
      const count = await db.query(`SELECT count(*)::int AS total FROM rescue.ndrs
        WHERE tenant_id=$1 AND discovered_at > now()-interval '1 day'`, [s.tenant]);
      if (count.rows[0].total >= 100) throw new Fault("throttled");
      await db.query("INSERT INTO rescue.brands(tenant_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING", [s.tenant, brand]);
      const shipment = (await db.query(`INSERT INTO rescue.shipments(tenant_id,awb,contact) VALUES($1,$2,$3) RETURNING id`,
        [s.tenant, awb, s.digest("judge-contact:" + awb)])).rows[0];
      return (await db.query(`INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,reason,status,brand,preferred)
        VALUES($1,$2,$3,$4,'open',$5,$6) RETURNING id`, [s.tenant, shipment.id, awb, reason, brand, language])).rows[0].id as string;
    });
    const conversation = await initialize(s, id, now, false);
    if (!conversation) throw new Fault("storage");
    const outreach = (await s.pool.query(`SELECT id FROM rescue.scheduled_jobs
      WHERE tenant_id=$1 AND conversation_id=$2 AND kind='outreach' AND status='ready'`, [s.tenant, conversation])).rows[0];
    if (outreach) await new Agent(s, configured()).jobs.step(false, outreach.id);
    const invite = await transaction(s.pool, async (db) => generate(db, s, await lock(db, s, conversation)));
    return reply({ link: "/chat#" + invite }, 201);
  } catch (error) {
    return reply({ error: error instanceof Fault && error.code === "throttled" ? "rate_limited" : "chat_unavailable" },
      error instanceof Fault && error.code === "throttled" ? 429 : 503);
  }
}

export async function runJudgeChat(req: Request) {
  try {
    const s = await judgeStore();
    return customer(req, new Agent(s, configured()), process.env.APP_BASE_URL!, true, true);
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
    const service = new Agent(s, configured()).service;
    const customer = service.accounts.sessionToken(raw);
    const id = await service.accounts.scoped(customer);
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
