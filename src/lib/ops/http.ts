import "server-only";
import { randomUUID } from "node:crypto";
import { operatingCosts } from "./costs";
import { manageInvitation } from "../conversations/invitations";
import { heartbeatStatus } from "../jobs/heartbeat";
import { z } from "zod";
import { transaction, type Store } from "../db/store";
import { Accounts, fingerprint } from "../conversations/access";
import { Operations, shipmentTimeline } from "../conversations/operations";
import { Conversations } from "../conversations/service";
import { editBrand, brandPolicy, content } from "../conversations/policy";
import { Fault, checked } from "../tms/schemas";
import { permit, read, reply } from "../customer/http";
import { filter, listing, analytics, type JudgeProgressInput } from "./queries";
import { logEvent } from "../config/runtime";
import { maskTranscript } from "./transcript";
import type { Memory } from "../security/gateway";

export function opsFailure(error: unknown, fallback = "operations_unavailable") {
  const cause = error instanceof Fault ? error.cause : error;
  const code = (cause as { code?: string } | undefined)?.code;
  let reason = fallback;
  if (["42P01", "42703", "3F000", "42883"].includes(code ?? "")) {
    reason = "database_schema_incomplete";
  } else if (code === "42501") {
    reason = "database_permissions";
  } else if (code === "28P01" || code === "28000") {
    reason = "database_credentials_rejected";
  } else if (
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code?.startsWith("08") ||
    (error instanceof Fault && error.code === "storage")
  ) {
    reason = "database_unavailable";
  }
  const reference = randomUUID();
  logEvent(reason, reference, "ops");
  return reply({ error: reason, reference }, 503);
}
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
  recordedChecks: z.boolean().default(false),
  screen: z.enum([
    "overview",
    "shipments",
    "inbox",
    "analytics",
    "system",
    "evaluation",
    "brands",
  ]),
  filters: filter,
  record: z.uuid().optional(),
  reveal: z.boolean().optional(),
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
  reports?: { pool: import("pg").Pool; localView?: boolean },
  sandboxSession?: () => Promise<string>,
  sandboxChecks: string[] = [],
  proxySession?: () => Promise<string>,
  pilotThrough?: string,
  publicDemo = false,
  judgeProgress?: JudgeProgressInput,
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
    if (publicDemo && (!secure || data?.command !== "view" || data.reveal === true))
      return reply({ error: "access_denied" }, 403);
    if ((sandboxSession || proxySession) && ["login", "logout"].includes(String(data?.command)))
      return reply({ error: "unsupported_command" }, 400);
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
      } catch (e) {
        if (e instanceof Fault && e.code === "invalid") return reply({}, 401);
        throw e;
      }
    }
    const providerSession = proxySession ?? sandboxSession;
    const session = publicDemo ? "" : providerSession
      ? await providerSession()
      : req.headers
          .get("cookie")
          ?.split(/;\s*/)
          .find((c) => c.startsWith(name + "="))
          ?.slice(name.length + 1);
    if (!publicDemo && !/^[-\w]{43}$/.test(session ?? "")) return reply({}, 401);
    const token = session ?? "";
    const actor = publicDemo ? {
      id: "00000000-0000-0000-0000-000000000000", role: "operator", login: "Judge",
    } : await transaction(s.pool, async (db) => {
      const user = await accounts.operator(db, token).catch((e: unknown) => {
        if (e instanceof Fault && e.code === "invalid") return null;
        throw e;
      });
      if (!user) return null;
      const row = (
        await db.query(
          "SELECT login FROM rescue.operators WHERE tenant_id=$1 AND id=$2",
          [s.tenant, user.id],
        )
      ).rows[0];
      return { ...user, login: row.login as string };
    });
    if (!actor) return reply({}, providerSession ? 403 : 401);
    if (sandboxSession && actor.role !== "operator")
      return reply({ error: "access_denied" }, 403);
    if (data?.command === "logout") {
      await accounts.revoke({ session: token });
      return cookie("");
    }
    if (!publicDemo)
      await permit(s, "ops:" + (proxySession ? s.digest("proxy:" + actor.id) : fingerprint(token)), 120);
    if (data?.command === "invitation") {
      const t = checked(
        z.strictObject({
          command: z.literal("invitation"),
          conversation: z.uuid(),
          version: z.number().int().nonnegative(),
          mode: z.enum(["issue", "rotate", "revoke", "distributed", "open"]),
          request: z.uuid(),
        }),
        data,
      );
      const raw = await manageInvitation(
        accounts,
        token,
        t.conversation,
        t.version,
        t.mode,
        t.request,
        !!sandboxSession,
      );
      return reply(raw ? { link: origin + "/chat#" + raw } : { ok: true });
    }
    if (data?.command === "brand") {
      if (actor.role !== "administrator") return reply({}, 403);
      const { policy } = checked(
        z.strictObject({ command: z.literal("brand"), policy: brandPolicy }),
        data,
      );
      await editBrand(accounts, token, policy, true);
      return reply({ ok: true });
    }
    if (data?.command !== "view") {
      const t = checked(change, data),
        c = new Conversations(s);
      switch (t.command) {
        case "takeover":
          await c.takeover(t.conversation, token, t.version, "Desk review");
          break;
        case "release":
          await c.release(t.conversation, token, t.version);
          break;
        case "close":
          await c.close(t.conversation, token, t.version);
          break;
        case "message":
          await c.human(
            t.conversation,
            token,
            t.request,
            checked(content, t.text),
            t.version,
          );
          break;
        case "evidence":
          await c.requestEvidence(t.conversation, token);
          break;
      }
      return reply({ ok: true });
    }
    const q = checked(query, data),
      f = q.filters;
    if (q.recordedChecks && !sandboxChecks.length)
      return reply({ error: "invalid" }, 400);
    if (q.screen === "evaluation" && actor.role !== "administrator" && !sandboxSession && !publicDemo)
      return reply({}, 403);
    const info = await transaction(s.pool, async (db) => {
      if (publicDemo) await db.query("SET TRANSACTION READ ONLY");
      else {
        const current = await accounts.operator(db, token);
        if (current.role !== actor.role) throw new Fault("auth");
      }
      const brands = (
        await db.query(
          "SELECT name,tone,opening,actions,languages,active FROM rescue.brands WHERE tenant_id=$1 ORDER BY name LIMIT 200",
          [s.tenant],
        )
      ).rows;
      const updates = !judgeProgress ? [] : Array.isArray(judgeProgress) ? judgeProgress : [judgeProgress];
      const pendingUpdates = updates.filter(({ state }) => state === "ESCALATED" || state === "ACTION_UNCERTAIN").length;
      const priority = (
        await db.query(
          `SELECT (count(*) + $3::int)::int n
           FROM rescue.conversations WHERE tenant_id=$1 AND state IN ('ESCALATED','ACTION_UNCERTAIN')
           AND NOT (ndr_id=ANY($2::uuid[]))`,
          [s.tenant, updates.map(({ source }) => source), pendingUpdates],
        )
      ).rows[0].n;
      const base = {
        sandbox: !!sandboxSession,
        proxy: !!proxySession,
        publicDemo,
        hasRecordedChecks: sandboxChecks.length > 0,
        hasPilotCohort: !!pilotThrough || (publicDemo && sandboxChecks.length > 0),
        simulation,
        login: actor.login,
        role: actor.role,
        workspace: s.digest("workspace").slice(-6),
        priority,
        brands,
      };
      if (q.screen === "evaluation") {
        const source = reports?.localView ? "rescue.evaluation_history" : "rescue.evaluation_runs";
        const runs = reports
          ? (
              await reports.pool.query(
                `SELECT id,started,status,mode,
                  CASE WHEN summary IS NOT NULL THEN jsonb_build_object(
                    'model', summary->'model', 'split', summary->'split',
                    'stats', summary->'stats',
                    'reserved', jsonb_build_object('total', summary#>'{reserved,total}',
                      'passed', summary#>'{reserved,passed}'),
                    'usage', CASE WHEN jsonb_typeof(summary->'usage')='object'
                      THEN (summary->'usage')-'calls' END
                  ) END AS summary
                 FROM ${source} WHERE id IN (
                    (SELECT id FROM ${source} ORDER BY started DESC,id DESC LIMIT $1)
                   UNION
                   (SELECT id FROM ${source} WHERE mode='genuine' AND status='completed' AND summary IS NOT NULL
                    ORDER BY started DESC,id DESC LIMIT 1)
                  ) ORDER BY started DESC,id DESC`,
                 [reports.localView ? 100 : 15],
              )
            ).rows
          : [];
        return { ...base, runs, evaluationConfigured: !!reports };
      }
      if (q.screen === "system") {
        const health = (
          await db.query(
            `SELECT count(*) FILTER(WHERE status='ready')::int pending,count(*) FILTER(WHERE status='dead')::int failed,
 count(*) FILTER(WHERE status='running')::int running,count(*) FILTER(WHERE status='waiting')::int waiting,
 (SELECT seen_at FROM rescue.worker_heartbeats WHERE tenant_id=$1) heartbeat,clock_timestamp() checked_at,
 max(updated_at) FILTER(WHERE status='done') last_job,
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
            worker: heartbeatStatus(health.heartbeat, health.checked_at.getTime()),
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
        const stats = await analytics(db, s.tenant, actor.id, f, sandboxChecks, q.recordedChecks, pilotThrough, judgeProgress);
        return {
          ...base,
          stats: {
            ...stats,
            costs: operatingCosts(stats, simulation ? {} : process.env),
          },
        };
      }
      const rows = (
        await db.query(
          listing(s.tenant, actor.id, f, undefined, q.screen === "inbox",
            sandboxChecks.length ? { ids: sandboxChecks, include: q.recordedChecks } : undefined, judgeProgress),
        )
      ).rows.map((r) => project(r, actor.id));
      if (!q.record) return { ...base, rows };
      const record = (
        await db.query(listing(s.tenant, actor.id, filter.parse({}), q.record, false, undefined, judgeProgress))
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
      const memory = !publicDemo && extra?.collected
        ? (s.recover(extra.collected, "memory:" + cid) as Memory)
        : null;
      const canRead = record.operator_id === actor.id || actor.role !== "operator" ||
        (!!sandboxSession && record.owner === "automation");
      if (q.reveal === true && cid && !canRead) throw new Fault("invalid");
      const transcriptVisible = !publicDemo && !!cid && canRead && q.reveal !== false;
      if (transcriptVisible) {
        await db.query(
          "INSERT INTO rescue.desk_audit(tenant_id,operator_id,kind,subject) VALUES($1,$2,'history',$3)",
          [s.tenant, actor.id, cid],
        );
      }
      const history = publicDemo ? [] : (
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
          text: transcriptVisible
            ? maskTranscript(
                s.recover(m.content, "msg:" + cid + ":" + m.id) as string,
                memory,
                m.at,
              )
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
          transcriptVisible,
          messages,
          more: history.length > 40,
          awb: record.awb as string,
        },
      };
    });
    if ("detail" in info) {
      const events = publicDemo
        ? await transaction(s.pool, async (db) => {
            await db.query("SET TRANSACTION READ ONLY");
            return shipmentTimeline(db, s.tenant, info.detail.awb, q.events * 50, 51);
          })
        : await new Operations(accounts).timeline(token, info.detail.awb, q.events * 50, 51);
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
    if (e instanceof Fault) {
      if (e.code === "conflict") return reply({ error: "conflict" }, 409);
      if (e.code === "throttled") return reply({ error: "rate_limited" }, 429);
      if (e.code === "invalid") return reply({ error: "invalid" }, e.status ?? 400);
      if (e.code === "auth") return reply({ error: "access_denied" }, 403);
    }
    return opsFailure(e);
  }
}
