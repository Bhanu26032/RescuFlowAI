import "server-only";
import { randomUUID } from "node:crypto";
import { type Store, transaction } from "../db/store";
import type { Tms } from "../tms/client";

type Response = Awaited<ReturnType<Tms["shipment"]>>;
type Observation = { kind: "delivery_confirmed" | "rto_confirmed"; at: Date };
type Decoder = (snapshot: Response) => Observation | null;
// A successful command, arbitrary status string and ordinary history are not
// proof of physical completion. Extend only after verified terminal samples.
// RTO_CONFIRMED is immediately observable on command acceptance. It
// confirms the RTO decision only and does not prove a physical return.
export const officialOutcome: Decoder = () => null;

export async function reconcileOne(
  s: Store,
  decode: Decoder = officialOutcome,
) {
  // Reuse the durable ledger as the work list and shipment events as the
  // attempt journal. A committed claim survives a crash during the network read.
  const job = await transaction(s.pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1),947)", [
      s.tenant,
    ]);
    const row = (
      await db.query(
        `SELECT a.id,a.shipment_id,a.updated_at,a.kind,h.awb
 FROM rescue.action_ledger a JOIN rescue.shipments h ON (h.id,h.tenant_id)=(a.shipment_id,a.tenant_id)
 CROSS JOIN LATERAL (SELECT count(*) n,max(at) last FROM rescue.shipment_events e WHERE e.tenant_id=a.tenant_id AND e.shipment_id=a.shipment_id AND e.correlation=a.id AND e.kind='outcome_check') p
 WHERE a.tenant_id=$1 AND a.state='SUCCEEDED' AND a.kind<>'opt-out'
 AND a.updated_at<now()-interval '5 minutes' AND a.updated_at>now()-interval '28 days'
 AND NOT EXISTS(SELECT 1 FROM rescue.action_ledger x WHERE x.tenant_id=a.tenant_id AND x.shipment_id=a.shipment_id AND x.state='SUCCEEDED' AND (x.updated_at,x.id)>(a.updated_at,a.id))
 AND NOT EXISTS(SELECT 1 FROM rescue.shipment_events e WHERE e.tenant_id=a.tenant_id AND e.shipment_id=a.shipment_id AND e.source='downstream' AND e.kind IN ('delivery_confirmed','rto_confirmed') AND e.at>a.updated_at)
 AND NOT EXISTS(SELECT 1 FROM rescue.shipment_events WHERE tenant_id=$1 AND kind='outcome_check' AND at>clock_timestamp()-interval '1 minute')
 AND (p.last IS NULL OR p.last<now()-interval '15 minutes'*power(2,least(6,p.n-1)))
 ORDER BY p.last NULLS FIRST,a.updated_at LIMIT 1`,
        [s.tenant],
      )
    ).rows[0];
    if (!row) return;
    const check = randomUUID();
    await db.query(
      "INSERT INTO rescue.shipment_events(tenant_id,shipment_id,kind,source,correlation,event_key) VALUES($1,$2,'outcome_check','sync',$3,$4)",
      [s.tenant, row.shipment_id, row.id, check],
    );
    return { ...row, check };
  });
  if (!job) return false;
  let observation: Observation | null = null,
    failure = "outcome_unavailable",
    paymentPending = false;
  try {
    const snapshot = await s.tms.shipment(job.awb);
    paymentPending = job.kind === "payment-mode" && snapshot.payment_mode === "PREPAID_PENDING";
    observation = decode(snapshot);
  } catch {
    failure = "outcome_read_failed";
  }
  await transaction(s.pool, async (db) => {
    const obs = observation;
    const args = [s.tenant, job.shipment_id, job.id];
    if (paymentPending)
      await db.query(
        `INSERT INTO rescue.shipment_events(tenant_id,shipment_id,correlation,event_key,kind,source)
         SELECT a.tenant_id,a.shipment_id,a.id,$4,'payment_awaiting','sync'
         FROM rescue.action_ledger a WHERE a.tenant_id=$1 AND a.shipment_id=$2 AND a.id=$3
         AND a.state='SUCCEEDED' AND NOT EXISTS(
           SELECT 1 FROM rescue.action_ledger x WHERE x.tenant_id=a.tenant_id AND x.shipment_id=a.shipment_id
           AND x.kind='payment-mode' AND (x.created_at,x.id)>(a.created_at,a.id))
         ON CONFLICT DO NOTHING`,
        [...args, "payment-awaiting:" + job.id],
      );
    if (
      obs &&
      ["delivery_confirmed", "rto_confirmed"].includes(obs.kind) &&
      obs.at instanceof Date &&
      obs.at > job.updated_at &&
      obs.at.getTime() <= Date.now()
    ) {
      const saved = await db.query(
        `INSERT INTO rescue.shipment_events(tenant_id,shipment_id,correlation,event_key,kind,source,at)
 SELECT a.tenant_id,a.shipment_id,a.id,$4,$5,'downstream',$6 FROM rescue.action_ledger a
 WHERE a.tenant_id=$1 AND a.shipment_id=$2 AND a.id=$3 AND a.state='SUCCEEDED' AND a.updated_at<$6 AND NOT EXISTS(
 SELECT 1 FROM rescue.action_ledger x WHERE x.tenant_id=a.tenant_id AND x.shipment_id=a.shipment_id AND x.state='SUCCEEDED' AND (x.updated_at,x.id)>(a.updated_at,a.id))
 ON CONFLICT DO NOTHING`,
        [...args, "terminal:" + job.id, obs.kind, obs.at],
      );
      if (saved.rowCount) return;
    }
    await db.query(
      "INSERT INTO rescue.shipment_events(tenant_id,shipment_id,correlation,event_key,kind,source) VALUES($1,$2,$3,$4,$5,'sync')",
      [...args, "result:" + job.check, failure],
    );
  });
  return true;
}
