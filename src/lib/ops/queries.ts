import "server-only";
import { z } from "zod";
import type { PoolClient } from "pg";
import { id, reason } from "../tms/schemas";
import { language, states } from "../conversations/policy";

export const filter = z
  .strictObject({
    awb: id.optional(),
    brand: z.string().min(1).max(100).optional(),
    reason: reason.optional(),
    status: z.enum(["open", "closed"]).optional(),
    language: language.optional(),
    state: z.enum([...Object.keys(states), "UNASSIGNED"]).optional(),
    resolution: z
      .enum(["Pending", "Verified", "Simulated", "Uncertain", "Failed", "Closed", "Stopped"])
      .optional(),
    owner: z.enum(["automation", "human", "mine"]).optional(),
    priority: z.enum(["all", "Critical", "High", "Review"]).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    order: z
      .enum(["Latest", "Oldest", "Priority", "Reference"])
      .default("Latest"),
    page: z.number().int().min(1).max(100000).default(1),
  })
  .refine((f) => !f.from || !f.to || f.from <= f.to);
type Filters = z.output<typeof filter>;
export type JudgeProgress = {
  source: string;
  official: boolean;
  officialAction?: string | null;
  state: string;
  status: string;
  resolution: string;
  owner: string;
  language: string;
  issue: string | null;
  escalation: string | null;
  action: string | null;
  execution: string | null;
  proposal: string | null;
  confirmation: string | null;
  paymentStatus: string | null;
  activity: Date;
  outreach: number;
  contacted: number;
  resolved: number;
};
export const batch = 20;
export function cohort(
  tenant: string,
  actor: string,
  f: Filters,
  record?: string,
  eventSelection?: { ids: string[]; include: boolean; discoveredThrough?: string },
  progress?: JudgeProgress,
) {
  const params: (string | string[])[] = [tenant],
    where = ["n.tenant_id=$1"],
    outer: string[] = [];
  function add(value: string | undefined, expression: string, after = false) {
    if (value)
      (after ? outer : where).push(
        expression.replace("?", "$" + params.push(value)),
      );
  }
  add(record, "n.id=?");
  if (eventSelection) {
    const match = "n.external_id=ANY($" + params.push(eventSelection.ids) + "::text[])";
    where.push(eventSelection.include ? match : "NOT (" + match + ")");
    add(eventSelection.discoveredThrough, "n.discovered_at<=?::timestamptz");
  }
  add(f.awb, "h.awb=?");
  add(
    f.from,
    "coalesce(n.attempted_at,n.discovered_at)>=?::date::timestamp AT TIME ZONE 'Asia/Kolkata'",
  );
  add(
    f.to,
    "coalesce(n.attempted_at,n.discovered_at)<(?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata'",
  );
  add(f.brand, "coalesce(b.name,n.brand,'Default')=?");
  add(f.reason, "n.reason=?");
  add(f.status, "status=?", true);
  add(f.language, "language=?", true);
  add(f.state, "state=?", true);
  if (f.owner === "mine") add(actor, "operator_id=?::uuid", true);
  else add(f.owner, "owner=?", true);
  add(f.resolution, "resolution=?", true);
  if (f.priority === "all") outer.push("priority IS NOT NULL");
  else add(f.priority, "priority=?", true);
  const scope = progress ? `LEFT JOIN jsonb_to_record($${params.push(JSON.stringify({
    source: progress.source, official: progress.official, official_action: progress.officialAction,
    state: progress.state, status: progress.status,
    resolution: progress.resolution, owner: progress.owner, language: progress.language,
    issue: progress.issue, escalation: progress.escalation, activity: progress.activity,
    action: progress.action, execution: progress.execution, proposal: progress.proposal,
    confirmation: progress.confirmation, payment_status: progress.paymentStatus,
    outreach: progress.outreach, contacted: progress.contacted, resolved: progress.resolved,
  }))}::jsonb)
   AS live(source uuid,official boolean,official_action text,state text,status text,resolution text,owner text,language text,issue text,
     escalation text,action text,execution text,proposal text,confirmation text,payment_status text,
     activity timestamptz,outreach int,contacted int,resolved int) ON live.source=n.id` : "";
  const current = (field: string, original: string) => progress
    ? `CASE WHEN live.source IS NOT NULL THEN live.${field} ELSE ${original} END` : original;
  const active = (field: string) => progress ? `coalesce(live.${field},0)>0` : "false";
  const official = progress ? "coalesce(live.official,false)" : "false";
  const sql = `WITH base AS (
 SELECT n.id,n.shipment_id,h.awb,coalesce(b.name,n.brand,'Default') brand,n.reason,${current("status", "n.status")} status,
 greatest(0,floor(extract(epoch from now()-coalesce(n.attempted_at,n.discovered_at))/60))::int age,coalesce(n.attempted_at,n.discovered_at) origin,n.attempted_at,
 ${current("language", "coalesce(c.language,n.preferred)")} language,
 ${current("state", "coalesce(c.state,'UNASSIGNED')")} state,${current("owner", "c.owner")} owner,o.login assigned,
 c.id conversation,c.operator_id,c.version,c.outreach_at,c.replied_at,c.resolved_at,${current("escalation", "c.escalation")} escalation,
 (${active("outreach")}) live_outreach,(${active("contacted")}) live_contact,
 (${active("resolved")} AND NOT ${official}) simulated_resolution,
 (${active("resolved")} AND ${official}) official_resolution,
 ${progress ? "CASE WHEN live.official THEN live.official_action END" : "NULL::text"} official_action,
 ${current("activity", "coalesce(c.updated_at,n.discovered_at)")} activity,
 ${current("action", "a.kind")} action,${current("execution", "a.state")} execution,a.updated_at executed,
 ${current("proposal", "p.kind")} proposal,${current("confirmation", "p.status")} confirmation,
 ${current("payment_status", `CASE WHEN pay.state='UNCERTAIN' THEN 'Payment change unresolved'
 WHEN p.kind='payment-mode' AND p.status='proposed' THEN 'Prepaid requested · awaiting consent'
 WHEN pay.state IN ('PENDING','IN_PROGRESS') THEN 'Prepaid requested · processing'
 WHEN pay.state='FAILED' THEN 'Payment change failed'
 WHEN pay.state='SUCCEEDED' AND EXISTS(
   SELECT 1 FROM rescue.shipment_events e WHERE e.tenant_id=$1 AND e.shipment_id=n.shipment_id
   AND e.event_key='payment-awaiting:'||pay.id::text AND e.kind='payment_awaiting'
 ) THEN 'Awaiting payment · last verified status'
 WHEN pay.state='SUCCEEDED' THEN 'Prepaid accepted · payment unverified'
 WHEN n.reason='COD_NOT_READY' THEN 'COD reported' END`)} payment_status,
 CASE WHEN a.state='SUCCEEDED' AND a.kind<>'opt-out' THEN
 (SELECT CASE WHEN count(distinct kind)=1 THEN min(kind) WHEN count(*)>0 THEN 'outcome_unavailable' END FROM rescue.shipment_events e WHERE e.tenant_id=$1 AND e.shipment_id=n.shipment_id AND e.source='downstream' AND e.kind IN ('delivery_confirmed','rto_confirmed') AND e.at>a.updated_at) END terminal,
 (SELECT kind FROM rescue.shipment_events e WHERE e.tenant_id=$1 AND e.shipment_id=n.shipment_id AND e.correlation=a.id AND e.kind IN ('outcome_unavailable','outcome_read_failed','outcome_check') ORDER BY id DESC LIMIT 1) last_check,
 ${current("resolution", `CASE WHEN a.state='UNCERTAIN' OR c.state='ACTION_UNCERTAIN' THEN 'Uncertain'
 WHEN c.state='OPTED_OUT' THEN 'Stopped' WHEN c.resolved_at IS NOT NULL THEN 'Verified'
 WHEN c.state='CLOSED' THEN 'Closed' WHEN a.state='FAILED' THEN 'Failed' ELSE 'Pending' END`)} resolution,
 ${current("issue", `CASE WHEN a.state='UNCERTAIN' OR c.state='ACTION_UNCERTAIN' THEN 'Uncertain write'
 WHEN c.state IN ('OPTED_OUT','CLOSED','RESOLVED') THEN NULL
 WHEN c.state='ESCALATED' THEN coalesce(c.escalation,'Human help')
 WHEN j.failed THEN 'Failed job'
 WHEN a.state='FAILED' THEN 'Failed write'
 WHEN ev.kind='serviceability_unavailable' THEN 'Pincode check unavailable'
 WHEN coalesce(n.attempted_at,n.discovered_at)<now()-interval '2 hours' THEN 'Over two hours' END`)} issue
 FROM rescue.ndrs n JOIN rescue.shipments h ON (h.tenant_id,h.id)=(n.tenant_id,n.shipment_id)
 LEFT JOIN rescue.conversations c ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id)
 LEFT JOIN rescue.brands b ON (b.tenant_id,b.id)=(n.tenant_id,c.brand_id)
 LEFT JOIN rescue.operators o ON (o.tenant_id,o.id)=(n.tenant_id,c.operator_id)
 LEFT JOIN rescue.confirmations p ON (p.tenant_id,p.id)=(n.tenant_id,c.confirmation)
 LEFT JOIN rescue.action_ledger a ON (a.tenant_id,a.confirmation)=(n.tenant_id,c.confirmation)
 LEFT JOIN LATERAL (
   SELECT id,state FROM rescue.action_ledger x
   WHERE x.tenant_id=n.tenant_id AND x.shipment_id=n.shipment_id AND x.kind='payment-mode'
   ORDER BY x.created_at DESC,x.id DESC LIMIT 1
 ) pay ON true
 LEFT JOIN (SELECT conversation_id,true failed FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND status='dead' GROUP BY conversation_id) j ON j.conversation_id=c.id
 LEFT JOIN (SELECT DISTINCT ON (correlation) correlation,kind FROM rescue.shipment_events WHERE tenant_id=$1 AND kind IN ('serviceability_unavailable','serviceability_verified','serviceability_rejected') ORDER BY correlation,id DESC) ev ON ev.correlation=c.id
 ${scope}
 WHERE ${where.join(" AND ")}),
 ranked AS (SELECT *,CASE WHEN issue='Uncertain write' THEN 'Critical' WHEN issue='Over two hours' THEN 'Review' WHEN issue IS NOT NULL THEN 'High' END priority FROM base),
 cases AS (SELECT * FROM ranked ${outer.length ? "WHERE " + outer.join(" AND ") : ""})`;
  return { sql, params };
}
const orders = {
  Latest: "activity DESC",
  Oldest: "origin",
  Priority: "priority NULLS LAST,origin",
  Reference: "awb",
};
export function listing(
  tenant: string,
  actor: string,
  f: Filters,
  record?: string,
  inbox = false,
  eventSelection?: { ids: string[]; include: boolean },
  progress?: JudgeProgress,
) {
  const { sql, params } = cohort(tenant, actor, f, record, eventSelection, progress);
  return {
    text:
      sql +
      `, selected AS (SELECT *,count(*) over()::int total FROM cases ${inbox ? "WHERE conversation IS NOT NULL" : ""}
 ORDER BY ${orders[f.order]},id LIMIT ${batch} OFFSET ${(f.page - 1) * batch})
 SELECT s.*,m.sender FROM selected s LEFT JOIN LATERAL(SELECT sender FROM rescue.messages
 WHERE tenant_id=$1 AND conversation_id=s.conversation ORDER BY seq DESC LIMIT 1)m ON true ORDER BY ${orders[f.order]},s.id`,
    values: params,
  };
}
export async function analytics(
  db: PoolClient,
  tenant: string,
  actor: string,
  f: Filters,
  sandboxChecks: string[] = [],
  recordedChecks = false,
  pilotThrough?: string,
  progress?: JudgeProgress,
) {
  const { sql, params } = cohort(
    tenant,
    actor,
    f,
    undefined,
    sandboxChecks.length ? {
      ids: sandboxChecks, include: recordedChecks,
      discoveredThrough: recordedChecks ? undefined : pilotThrough,
    } : undefined,
    progress,
  );
  return (
    await db.query(
      sql +
        `,
 evidence AS (SELECT shipment_id,min(kind) kind,min(at) at FROM rescue.shipment_events WHERE tenant_id=$1 AND source='downstream'
 AND kind IN ('delivery_confirmed','rto_confirmed') GROUP BY shipment_id HAVING count(distinct kind)=1),
 facts AS (SELECT c.*,d.kind outcome,d.at delivered,NOT simulated_resolution AND execution='SUCCEEDED' AND action IN ('address','reattempt','payment-mode') initiated,
 official_action IN ('address','reattempt','payment-mode') official_initiated,
 EXISTS(SELECT 1 FROM rescue.conversation_events ce WHERE ce.tenant_id=$1 AND ce.conversation_id=c.conversation AND ce.kind='takeover') AS taken_over,
 row_number() OVER(PARTITION BY c.shipment_id ORDER BY resolved_at NULLS LAST,c.origin,c.id) resolution_rank,
 extract(epoch FROM resolved_at-min(c.origin) OVER(PARTITION BY c.shipment_id)) seconds,
 extract(epoch FROM resolved_at-min(c.outreach_at) OVER(PARTITION BY c.shipment_id)) outreach_seconds
 FROM cases c LEFT JOIN evidence d ON d.shipment_id=c.shipment_id AND d.at>c.origin),
 costs AS (SELECT count(*)::int calls,sum(estimated_usd) cost,bool_and(estimated_usd IS NOT NULL AND provider IN ('local','openai')) priced FROM rescue.ai_usage u JOIN cases c ON c.conversation=u.conversation_id WHERE u.tenant_id=$1),
 summary AS (SELECT count(*)::int reports,count(distinct shipment_id)::int shipments,
 count(distinct shipment_id) FILTER(WHERE outreach_at IS NOT NULL OR live_outreach OR EXISTS(
   SELECT 1 FROM rescue.scheduled_jobs j WHERE j.tenant_id=$1 AND j.conversation_id=facts.conversation AND j.kind='outreach' AND j.attempts>0
 ))::int outreach_attempted,
 count(distinct shipment_id) FILTER(WHERE outreach_at IS NOT NULL OR live_outreach)::int outreach,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL OR live_contact)::int contacted,
 count(distinct shipment_id) FILTER(WHERE (initiated AND action='address') OR official_action='address')::int addresses,
 count(distinct shipment_id) FILTER(WHERE (initiated AND action='payment-mode') OR official_action='payment-mode')::int prepaid,
 count(distinct shipment_id) FILTER(WHERE (initiated AND action='reattempt') OR official_action='reattempt')::int scheduled,
 count(distinct shipment_id) FILTER(WHERE (NOT simulated_resolution AND execution='SUCCEEDED' AND action='rto') OR official_action='rto')::int rto_started,
 count(distinct shipment_id) FILTER(WHERE (initiated AND (outcome IS NULL OR delivered<=executed)) OR official_initiated)::int pending,
 count(distinct shipment_id) FILTER(WHERE state='OPTED_OUT')::int opted_out,
 count(distinct shipment_id) FILTER(WHERE taken_over)::int takeovers,
 count(distinct shipment_id) FILTER(WHERE state='ESCALATED' AND escalation='no_reply')::int silence_review,
 count(distinct shipment_id) FILTER(WHERE state='ESCALATED' AND escalation='customer_request')::int requested_help,
 count(distinct shipment_id) FILTER(WHERE state='ESCALATED' AND resolution<>'Uncertain' AND escalation IS DISTINCT FROM 'no_reply' AND escalation IS DISTINCT FROM 'customer_request')::int other_review,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL OR live_contact)::int responded,
 count(distinct shipment_id) FILTER(WHERE resolved_at IS NOT NULL OR simulated_resolution OR official_resolution)::int resolved,
 count(distinct shipment_id) FILTER(WHERE resolved_at IS NOT NULL OR official_resolution)::int verified_resolved,
 count(distinct shipment_id) FILTER(WHERE simulated_resolution)::int simulated_resolved,
 count(distinct shipment_id) FILTER(WHERE official_resolution)::int official_resolved,
 count(distinct shipment_id) FILTER(WHERE initiated OR official_initiated)::int initiated,
 count(distinct shipment_id) FILTER(WHERE initiated AND outcome='delivery_confirmed' AND executed<delivered)::int rescued,
 count(distinct shipment_id) FILTER(WHERE outcome IS NOT NULL)::int known,
 count(distinct shipment_id) FILTER(WHERE outcome='rto_confirmed')::int returned,
 count(distinct shipment_id) FILTER(WHERE initiated AND action='reattempt' AND executed<delivered)::int completed,
 count(distinct shipment_id) FILTER(WHERE initiated AND action='reattempt' AND executed<delivered AND outcome='delivery_confirmed')::int successful,
 count(distinct shipment_id) FILTER(WHERE resolution='Uncertain')::int uncertain,
 count(*) FILTER(WHERE issue IS NOT NULL)::int queue,
 count(*) FILTER(WHERE seconds>=0 AND resolution_rank=1)::int resolution_samples,
 (avg(seconds) FILTER(WHERE seconds>=0 AND resolution_rank=1))::float8 average,
 percentile_cont(.5) WITHIN GROUP(ORDER BY seconds) FILTER(WHERE seconds>=0 AND resolution_rank=1) median,
 count(*) FILTER(WHERE outreach_seconds>=0 AND resolution_rank=1)::int outreach_resolution_samples,
 (avg(outreach_seconds) FILTER(WHERE outreach_seconds>=0 AND resolution_rank=1))::float8 outreach_average FROM facts),
 groups AS (SELECT dimension,label,count(distinct shipment_id)::int volume,
 count(distinct shipment_id) FILTER(WHERE outreach_at IS NOT NULL OR live_outreach)::int outreach,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL OR live_contact)::int contacted,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL OR live_contact)::int responded,
 count(distinct shipment_id) FILTER(WHERE resolved_at IS NOT NULL OR simulated_resolution OR official_resolution)::int resolved,
 count(distinct shipment_id) FILTER(WHERE taken_over)::int help,
 count(distinct shipment_id) FILTER(WHERE resolution='Uncertain')::int uncertain
 FROM facts CROSS JOIN LATERAL(VALUES ('Day',to_char(origin AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD')),('Reason',reason),
 ('Outcome',CASE WHEN simulated_resolution THEN 'Simulated resolution' WHEN official_resolution THEN 'Official sandbox resolution' ELSE resolution END),
 ('Language',coalesce(language,'Unknown')),('Brand',brand)) g(dimension,label)
 GROUP BY dimension,label),
 places AS (SELECT *,row_number() over(partition by dimension order by CASE WHEN dimension='Day' THEN label END DESC,volume DESC,label) pos FROM groups)
 SELECT summary.*,
 contacted*100.0::float8/nullif(shipments,0) contact_rate,
 resolved*100.0::float8/nullif(shipments,0) resolution_rate,
 CASE WHEN known>0 THEN rescued*100.0::float8/nullif(shipments,0) END rescue_rate,
 successful*100.0::float8/nullif(completed,0) reattempt_success_rate,
 costs.calls,CASE WHEN costs.priced THEN costs.cost END cost,
 coalesce((SELECT json_agg(places ORDER BY dimension,pos) FROM places WHERE pos<=30),'[]') series FROM summary,costs`,
      params,
    )
  ).rows[0];
}
