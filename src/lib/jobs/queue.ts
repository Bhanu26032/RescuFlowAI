import "server-only";
import type { PoolClient } from "pg";
import { Store, transaction } from "../db/store";
import { Fault } from "../tms/schemas";

const priorities = {
  opt_out: 0,
  action: 1,
  escalate: 2,
  reminder: 3,
  outreach: 3,
  overdue: 3,
  initialize: 4,
  poll_open: 5,
  poll_closed: 5,
};
export type Kind = keyof typeof priorities;
export type Job = {
  id: string;
  kind: Kind;
  conversation_id: string | null;
  ndr_id: string | null;
  correlation: string | null;
  lease: string;
  attempts: number;
};
export type Result = "done" | "waiting" | Date;
export async function enqueue(
  db: PoolClient,
  s: Store,
  kind: Kind,
  due: Date,
  conversation?: string,
  correlation?: string,
) {
  const key = kind + ":" + (correlation ?? conversation ?? "tenant");
  await db.query(
    `INSERT INTO rescue.scheduled_jobs(tenant_id,kind,dedupe,due,priority,conversation_id,correlation)
 VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(tenant_id,dedupe) DO NOTHING`,
    [s.tenant, kind, key, due, priorities[kind], conversation, correlation],
  );
}
export async function cancelAutomation(
  db: PoolClient,
  s: Store,
  id: string,
  completingEscalation = false,
) {
  await db.query(
    `UPDATE rescue.scheduled_jobs SET status='cancelled',lease=NULL,expires=NULL,updated_at=now()
 WHERE tenant_id=$1 AND conversation_id=$2 AND kind IN ('outreach','reminder','escalate','overdue')
 AND NOT ($3 AND kind='escalate' AND status='running')
 AND status IN ('ready','running','waiting')`,
    [s.tenant, id, completingEscalation],
  );
}
export async function owns(db: PoolClient, s: Store, j: Job, now: Date) {
  return !!(
    await db.query(
      "SELECT 1 FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND id=$2 AND status='running' AND lease=$3 AND expires>$4 FOR UPDATE",
      [s.tenant, j.id, j.lease, now],
    )
  ).rowCount;
}
export class Queue {
  constructor(
    readonly store: Store,
    readonly clock = () => new Date(),
  ) {}
  async schedulePolls() {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      await enqueue(db, s, "poll_open", this.clock());
      await enqueue(db, s, "poll_closed", this.clock());
    });
  }
  async claim(polling = true, target?: string) {
    const s = this.store;
    return transaction(s.pool, async (db) => {
      const args = [s.tenant, this.clock()];
      await db.query(
        `UPDATE rescue.scheduled_jobs SET status='dead',lease=NULL,expires=NULL,updated_at=$2,error_code='expired'
 WHERE tenant_id=$1 AND status='running' AND expires<=$2 AND attempts>=max_attempts`,
        args,
      );
      const row = await db.query<Job>(
        `WITH next AS (
 SELECT id FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND attempts<max_attempts
 AND ($3::boolean OR kind NOT IN ('poll_open','poll_closed'))
 AND ($4::uuid IS NULL OR id=$4)
 AND ((status='ready' AND due<=$2) OR (status='running' AND expires<=$2))
 ORDER BY priority,due,id LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE rescue.scheduled_jobs j SET status='running',attempts=attempts+1,lease=gen_random_uuid(),
 expires=$2::timestamptz+interval '180 seconds',updated_at=$2 FROM next WHERE j.id=next.id RETURNING j.*`,
        [...args, polling, target],
      );
      return row.rows[0] ?? null;
    });
  }
  async finish(job: Job, result: Result | "retry", error?: unknown) {
    const s = this.store;
    return transaction(s.pool, async (db) => {
      const now = this.clock();
      if (!(await owns(db, s, job, now))) return false;
      const recurring = result instanceof Date;
      const due = recurring
        ? result
        : new Date(
            now.getTime() + Math.min(300000, 1000 * 2 ** (job.attempts - 1)),
          );
      const code =
        result !== "retry"
          ? null
          : error instanceof Fault
            ? error.code
            : "handler";
      await db.query(
        `UPDATE rescue.scheduled_jobs SET status=CASE WHEN $3='retry' THEN
 CASE WHEN attempts>=max_attempts THEN 'dead' ELSE 'ready' END ELSE $3 END,
 attempts=CASE WHEN $4 THEN 0 ELSE attempts END,lease=NULL,expires=NULL,updated_at=$5,
 due=CASE WHEN $3 IN ('retry','ready') THEN $6 ELSE due END,error_code=$7
 WHERE tenant_id=$1 AND id=$2`,
        [
          s.tenant,
          job.id,
          recurring ? "ready" : result,
          recurring,
          now,
          due,
          code,
        ],
      );
      return true;
    });
  }
  async wakeMessaging(id?: string) {
    const s = this.store;
    await transaction(s.pool, (db) =>
      db.query(
        `UPDATE rescue.scheduled_jobs j SET status='ready',attempts=0,updated_at=now()
 FROM rescue.conversations c JOIN rescue.ndrs n ON (n.tenant_id,n.id)=(c.tenant_id,c.ndr_id)
 JOIN rescue.shipments h ON (h.tenant_id,h.id)=(c.tenant_id,c.shipment_id)
 JOIN rescue.brands b ON (b.tenant_id,b.id)=(c.tenant_id,c.brand_id)
 WHERE j.tenant_id=$1 AND j.status='waiting' AND (j.tenant_id,j.conversation_id)=(c.tenant_id,c.id)
 AND ($2::uuid IS NULL OR c.id=$2) AND c.owner='automation' AND c.replied_at IS NULL
 AND ((j.kind='outreach' AND c.state='NEW' AND c.outreach_at IS NULL)
 OR (j.kind='reminder' AND c.state='AWAITING_REPLY' AND c.reminder_at IS NULL AND c.outreach_at IS NOT NULL))
 AND b.active AND n.status='open' AND h.contact IS NOT NULL AND NOT EXISTS
 (SELECT 1 FROM rescue.opt_outs o WHERE o.tenant_id=c.tenant_id AND o.contact IN (h.contact,'shipment:'||h.id))`,
        [s.tenant, id],
      ),
    );
  }
}
