import "server-only";
import { z } from "zod";
import { transaction } from "../db/store";
import { checked, id, reason } from "../tms/schemas";
import { states } from "./policy";
import { Accounts } from "./access";

const filters = z.strictObject({
  state: z.enum(Object.keys(states) as [string, ...string[]]).optional(),
  reason: reason.optional(),
  brand: z.string().trim().min(1).max(100).optional(),
  awb: id.optional(),
  review: z.enum(["uncertain", "escalated", "dead"]).optional(),
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().nonnegative().default(0),
});
export class Operations {
  constructor(private accounts: Accounts) {}
  async list(session: string, input: z.input<typeof filters> = {}) {
    const f = checked(filters, input),
      s = this.accounts.store;
    return transaction(s.pool, async (db) => {
      await this.accounts.operator(db, session);
      return (
        await db.query(
          `SELECT c.id,c.state,c.reason,b.name AS brand,h.awb,c.owner,c.version,c.escalation,c.updated_at,
 c.operator_id,a.state AS action_state,a.attempts,a.error_code,coalesce(r.uncertain,false) AS uncertain,r.dead
 FROM rescue.conversations c
 JOIN rescue.brands b ON (b.tenant_id,b.id)=(c.tenant_id,c.brand_id)
 JOIN rescue.shipments h ON (h.tenant_id,h.id)=(c.tenant_id,c.shipment_id)
 LEFT JOIN rescue.action_ledger a ON (a.tenant_id,a.confirmation)=(c.tenant_id,c.confirmation)
 LEFT JOIN LATERAL (SELECT bool_or(l.state='UNCERTAIN') AS uncertain,bool_or(j.status='dead') AS dead
 FROM rescue.scheduled_jobs j LEFT JOIN rescue.action_ledger l ON (l.tenant_id,l.confirmation)=(j.tenant_id,j.correlation)
 WHERE j.tenant_id=c.tenant_id AND j.conversation_id=c.id) r ON true
 WHERE c.tenant_id=$1 AND ($2::text IS NULL OR c.state=$2) AND ($3::text IS NULL OR c.reason=$3)
 AND ($4::text IS NULL OR b.name=$4) AND ($5::text IS NULL OR h.awb=$5)
 AND ($6::text IS NULL OR ($6='uncertain' AND r.uncertain) OR ($6='escalated' AND c.state='ESCALATED') OR ($6='dead' AND r.dead))
 ORDER BY c.updated_at DESC,c.id LIMIT $7 OFFSET $8`,
          [
            s.tenant,
            f.state,
            f.reason,
            f.brand,
            f.awb,
            f.review,
            f.limit,
            f.offset,
          ],
        )
      ).rows;
    });
  }
  async timeline(session: string, awb: string,offset=0,limit:number|null=null) {
    const s = this.accounts.store;
    return transaction(s.pool, async (db) => {
      await this.accounts.operator(db, session);
      return shipmentTimeline(db, s.tenant, awb, offset, limit);
    });
  }
  async metrics(session: string) {
    const s = this.accounts.store;
    return transaction(s.pool, async (db) => {
      await this.accounts.operator(db, session);
      // Lifetime initialized NDR cohort. Aggregate each one-to-many relation separately.
      return (
        await db.query(
          `WITH cohort AS (SELECT c.*,coalesce(n.attempted_at,n.discovered_at) AS origin
 FROM rescue.conversations c JOIN rescue.ndrs n ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id) WHERE c.tenant_id=$1),
 actions AS (SELECT a.* FROM rescue.action_ledger a WHERE a.tenant_id=$1 AND EXISTS
 (SELECT FROM cohort c WHERE c.shipment_id=a.shipment_id)),
 downstream AS (SELECT shipment_id,min(kind) AS kind,min(at) AS at FROM rescue.shipment_events WHERE tenant_id=$1 AND source='downstream'
 AND kind IN ('delivery_confirmed','rto_confirmed') AND shipment_id IN (SELECT shipment_id FROM cohort)
 GROUP BY shipment_id HAVING count(distinct kind)=1)
 SELECT count(*)::int AS eligible_ndrs,count(distinct shipment_id)::int AS shipments,
 count(distinct shipment_id) FILTER(WHERE outreach_at IS NOT NULL)::int AS outreach,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL)::int AS contacted,
 (SELECT count(*)::int FROM rescue.messages WHERE tenant_id=$1 AND sender='customer') AS customer_messages,
 count(distinct shipment_id) FILTER(WHERE replied_at IS NOT NULL)::int AS responded,
 count(resolved_at)::int AS resolved,count(reminder_at)::int AS reminders,
 percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM resolved_at-origin)) FILTER(WHERE resolved_at>=origin) AS median_resolution_seconds,
 percentile_cont(0.5) WITHIN GROUP(ORDER BY latency_ms) AS median_outreach_ms,
 (SELECT count(distinct conversation_id)::int FROM rescue.conversation_events WHERE tenant_id=$1 AND new_state='ESCALATED') AS escalations,
 (SELECT count(*)::int FROM actions WHERE state='SUCCEEDED' AND kind IN ('address','reattempt','payment-mode')) AS verified_rescue_actions,
 (SELECT count(*)::int FROM actions WHERE state='SUCCEEDED' AND kind='rto') AS accepted_returns,
 (SELECT count(*)::int FROM actions WHERE state IN ('PENDING','IN_PROGRESS')) AS pending,
 (SELECT count(*)::int FROM actions WHERE state='UNCERTAIN') AS uncertain,
 (SELECT count(*)::int FROM downstream WHERE kind='delivery_confirmed') AS deliveries,
 (SELECT count(*)::int FROM downstream d WHERE kind='delivery_confirmed' AND EXISTS
 (SELECT FROM actions a WHERE a.shipment_id=d.shipment_id AND a.state='SUCCEEDED' AND a.kind IN ('address','reattempt','payment-mode') AND a.updated_at<d.at)) AS rescued,
 (SELECT count(*)::int FROM downstream WHERE kind='rto_confirmed') AS confirmed_rtos,
 count(distinct shipment_id)::int-(SELECT count(distinct shipment_id)::int FROM downstream) AS unknown_outcomes,
 (SELECT sum(input_tokens) FROM rescue.ai_usage WHERE tenant_id=$1) AS input_tokens,
 (SELECT sum(output_tokens) FROM rescue.ai_usage WHERE tenant_id=$1) AS output_tokens,
 (SELECT sum(estimated_usd) FROM rescue.ai_usage WHERE tenant_id=$1) AS estimated_usd,
 (SELECT count(*)::int FROM rescue.ai_usage WHERE tenant_id=$1 AND estimated_usd IS NULL) AS unpriced
 FROM cohort`,
          [s.tenant],
        )
      ).rows[0];
    });
  }
}

export async function shipmentTimeline(db: import("pg").PoolClient, tenant: string, awb: string, offset: number, limit: number | null) {
  // Conversation events already have a shipment-event mirror. Enrich it once.
  return (await db.query(
    `SELECT e.id,e.at,e.kind,e.source,coalesce(v.conversation_id,a.conversation_id,c.id) AS conversation_id,
 v.old_state,v.new_state,v.version,a.kind AS action
 FROM rescue.shipment_events e JOIN rescue.shipments h ON (h.tenant_id,h.id)=(e.tenant_id,e.shipment_id)
 LEFT JOIN rescue.conversations c ON (c.tenant_id,c.shipment_id,c.id)=(e.tenant_id,e.shipment_id,e.correlation)
 LEFT JOIN rescue.conversation_events v ON (v.tenant_id,v.conversation_id)=(c.tenant_id,c.id) AND e.event_key='conversation:'||v.id
 LEFT JOIN rescue.action_ledger a ON (a.tenant_id,a.shipment_id,a.id)=(e.tenant_id,e.shipment_id,e.correlation)
 WHERE h.tenant_id=$1 AND h.awb=$2 ORDER BY e.at,e.id OFFSET $3 LIMIT $4`,
    [tenant, checked(id, awb), offset, limit],
  )).rows;
}
