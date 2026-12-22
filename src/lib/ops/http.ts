import "server-only";
import { operatingCosts } from "./costs";
import { manageInvitation } from "../conversations/invitations";
import { heartbeatStatus } from "../jobs/heartbeat";
import { z } from "zod";
import { transaction, type Store } from "../db/store";
import { Accounts, fingerprint } from "../conversations/access";
import { Operations } from "../conversations/operations";
import { Conversations } from "../conversations/service";
import { editBrand, brandPolicy, content } from "../conversations/policy";
import { Fault, checked } from "../tms/schemas";
import { permit, read, reply } from "../customer/http";
import { filter, listing, analytics } from "./queries";
const auth = z.strictObject({
  command: z.literal("login"),
  login: z.string().trim().min(3).max(64),
  password: z.string().min(12).max(256),
});
const change = z.strictObject({
  command: z.enum(["takeover", "release", "close", "message", "evidence"]),
  conversation: z.uuid(),
  version: z.number().int().nonnegative(),
  request: z.uuid(),
  text: content.optional(),
});
const query = z.strictObject({
  command: z.literal("view"),
  screen: z.enum([
    "overview",
    "shipments",
    "inbox",
    "priority",
    "analytics",
    "system",
    "evaluation",
    "brands",
  ]),
  filters: filter,
  record: z.uuid().optional(),
  reveal: z.boolean().default(false),
  older: z.number().int().min(0).max(100000).default(0),
  events: z.number().int().min(0).max(100000).default(0),
});
function project(row: Record<string, unknown>, actor: string) {
  const { operator_id, ...rest } = row;
  return { ...rest, mine: operator_id === actor };
}
export async function desk(
  req: Request,
  s: Store,
  origin: string,
  simulation = false,
  reports?: import("pg").Pool,
) {
  try {
    const secure = origin.startsWith("https://"),
      name = secure ? "__Host-rf-desk" : "rf-desk-local";
    if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
      return reply({}, 403);
    if (
      req.method !== "POST" ||
      req.headers.get("origin") !== origin ||
      req.headers.get("x-rescue-ops") !== "1"
    )
      return reply({}, 403);
    const data = await read(req),
      accounts = new Accounts(s);
    function cookie(value: string) {
      const res = reply({ ok: true });
      res.headers.set(
        "Set-Cookie",
        name +
          "=" +
          value +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          (value ? 28800 : 0) +
          (secure ? "; Secure" : ""),
      );
      return res;
    }
    if (data?.command === "login") {
      await permit(s, "ops-login:" + s.tenant, 20);
      const body = checked(auth, data);
      await permit(s, "ops-user:" + s.digest(body.login.toLowerCase()), 6);
      try {
        return cookie(await accounts.signIn(body.login, body.password));
      } catch {
        return reply({}, 401);
      }
    }
    const session = req.headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((c) => c.startsWith(name + "="))
      ?.slice(name.length + 1);
    if (!session || !/^[-\w]{43}$/.test(session)) return reply({}, 401);
    const actor = await transaction(s.pool, async (db) => {
      const user = await accounts.operator(db, session).catch(() => null);
      if (!user) return null;
      const row = (
        await db.query(
          "SELECT login FROM rescue.operators WHERE tenant_id=$1 AND id=$2",
          [s.tenant, user.id],
        )
      ).rows[0];
      return { ...user, login: row.login as string };
    });
    if (!actor) return reply({}, 401);
    if (data?.command === "logout") {
      await accounts.revoke({ session });
      return cookie("");
    }
    await permit(s, "ops:" + fingerprint(session), 120);
    if (data?.command === "invitation") {
      const t = checked(
        z.strictObject({
          command: z.literal("invitation"),
          conversation: z.uuid(),
          version: z.number().int().nonnegative(),
          mode: z.enum(["issue", "rotate", "revoke", "distributed"]),
          request: z.uuid(),
        }),
        data,
      );
      const raw = await manageInvitation(
        accounts,
        session,
        t.conversation,
        t.version,
        t.mode,
        t.request,
      );
      return reply(raw ? { link: origin + "/chat#" + raw } : { ok: true });
    }
    if (data?.command === "brand") {
      if (actor.role !== "administrator") return reply({}, 403);
      const { policy } = checked(
        z.strictObject({ command: z.literal("brand"), policy: brandPolicy }),
        data,
      );
      await editBrand(accounts, session, policy, true);
      return reply({ ok: true });
    }
    if (data?.command !== "view") {
      const t = checked(change, data),
        c = new Conversations(s);
      switch (t.command) {
        case "takeover":
          await c.takeover(t.conversation, session, t.version, "Desk review");
          break;
        case "release":
          await c.release(t.conversation, session, t.version);
          break;
        case "close":
          await c.close(t.conversation, session, t.version);
          break;
        case "message":
          await c.human(
            t.conversation,
            session,
            t.request,
            checked(content, t.text),
            t.version,
          );
          break;
        case "evidence":
          await c.requestEvidence(t.conversation, session);
          break;
      }
      return reply({ ok: true });
    }
    const q = checked(query, data),
      f = q.filters;
    if (q.screen === "evaluation" && actor.role !== "administrator")
      return reply({}, 403);
    const info = await transaction(s.pool, async (db) => {
      await accounts.operator(db, session);
      const brands = (
        await db.query(
          "SELECT name,tone,opening,actions,languages,active FROM rescue.brands WHERE tenant_id=$1 ORDER BY name LIMIT 200",
          [s.tenant],
        )
      ).rows;
      const priority = (
        await db.query(
          "SELECT count(*)::int n FROM rescue.conversations WHERE tenant_id=$1 AND state IN ('ESCALATED','ACTION_UNCERTAIN')",
          [s.tenant],
        )
      ).rows[0].n;
      const base = {
        simulation,
        login: actor.login,
        role: actor.role,
        workspace: s.digest("workspace").slice(-6),
        priority,
        brands,
      };
      if (q.screen === "evaluation") {
        const runs = reports
          ? (
              await reports.query(
                "SELECT id,started,status,mode,(summary - 'rows') #- '{usage,calls}' AS summary FROM rescue.evaluation_runs ORDER BY started DESC LIMIT 15",
              )
            ).rows
          : [];
        return { ...base, runs };
      }
      if (q.screen === "system") {
        const health = (
          await db.query(
            `SELECT count(*) FILTER(WHERE status='ready')::int pending,count(*) FILTER(WHERE status='dead')::int failed,
 count(*) FILTER(WHERE status='running')::int running,count(*) FILTER(WHERE status='waiting')::int waiting,
 (SELECT seen_at FROM rescue.worker_heartbeats WHERE tenant_id=$1) heartbeat,max(updated_at) FILTER(WHERE status='done') last_job,
 (SELECT max(completed_at) FROM rescue.sync_checkpoints WHERE tenant_id=$1) sync,
 (SELECT count(*)::int FROM rescue.action_ledger WHERE tenant_id=$1 AND state='UNCERTAIN') uncertain
 FROM rescue.scheduled_jobs WHERE tenant_id=$1`,
            [s.tenant],
          )
        ).rows[0];
        return {
          ...base,
          health: {
            ...health,
            worker: heartbeatStatus(health.heartbeat),
            ai: simulation
              ? "Local TF-IDF · simulated TMS"
              : process.env.AI_PROVIDER === "local"
                ? "Local TF-IDF"
                : process.env.AI_PROVIDER === "openai" &&
                    process.env.OPENAI_API_KEY &&
                    process.env.OPENAI_MODEL
                  ? "Configured · unverified"
                  : "Unconfigured",
          },
        };
      }
      if (q.screen === "brands") return base;
      if (q.screen === "overview" || q.screen === "analytics") {
        const stats = await analytics(db, s.tenant, actor.id, f);
        return {
          ...base,
          stats: {
            ...stats,
            costs: operatingCosts(stats, simulation ? {} : process.env),
          },
        };
      }
      if (q.screen === "priority") {
        f.priority ??= "all";
        f.order = "Priority";
      }
      const rows = (
        await db.query(
          listing(s.tenant, actor.id, f, undefined, q.screen === "inbox"),
        )
      ).rows.map((r) => project(r, actor.id));
      if (!q.record) return { ...base, rows };
      const record = (
        await db.query(listing(s.tenant, actor.id, filter.parse({}), q.record))
      ).rows[0];
      if (!record) throw new Fault("invalid");
      const cid = record.conversation;
      const extra = (
        await db.query(
          `SELECT c.collected,(SELECT kind FROM rescue.shipment_events WHERE tenant_id=$1 AND correlation=$2 AND kind LIKE 'interpreted_%' ORDER BY id DESC LIMIT 1) intent,
 (SELECT array_agg(kind ORDER BY at) FROM rescue.shipment_events WHERE tenant_id=$1 AND shipment_id=$3 AND kind LIKE 'serviceability_%') checks
 FROM rescue.conversations c WHERE c.tenant_id=$1 AND c.id=$2`,
          [s.tenant, cid, record.shipment_id],
        )
      ).rows[0];
      const memory = extra?.collected
        ? (s.recover(extra.collected, "memory:" + cid) as { asked?: string })
        : null;
      if (q.reveal && cid) {
        if (record.operator_id !== actor.id && actor.role === "operator")
          throw new Fault("invalid");
        await db.query(
          "INSERT INTO rescue.desk_audit(tenant_id,operator_id,kind,subject) VALUES($1,$2,'history',$3)",
          [s.tenant, actor.id, cid],
        );
      }
      const history = (
        await db.query(
          "SELECT id,sender,seq,at,content FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 ORDER BY seq DESC LIMIT 41 OFFSET $3",
          [s.tenant, cid, q.older * 40],
        )
      ).rows;
      const messages = history
        .slice(0, 40)
        .reverse()
        .map((m) => ({
          seq: m.seq,
          at: m.at,
          sender: m.sender,
          text: q.reveal
            ? s.recover(m.content, "msg:" + cid + ":" + m.id)
            : "Private message",
        }));
      return {
        ...base,
        rows,
        detail: {
          ...project(record, actor.id),
          intent: extra?.intent,
          checks: extra?.checks?.slice(-5),
          asked: memory?.asked,
          messages,
          more: history.length > 40,
          awb: record.awb as string,
        },
      };
    });
    if ("detail" in info) {
      const events = await new Operations(accounts).timeline(
        session,
        info.detail.awb,
        q.events * 50,
        51,
      );
      return reply({
        ...info,
        events: events
          .slice(0, 50)
          .map(({ kind, at, source, action, new_state }) => ({
            kind,
            at,
            source,
            action,
            new_state,
          })),
        moreEvents: events.length > 50,
      });
    }
    return reply(info);
  } catch (e) {
    return reply(
      {},
      e instanceof Fault
        ? e.code === "conflict"
          ? 409
          : e.code === "throttled"
            ? 429
            : e.code === "invalid"
              ? (e.status ?? 400)
              : 503
        : 503,
    );
  }
}
