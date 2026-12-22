import "server-only";
import { generate } from "./invitations";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { Store, event, transaction } from "../db/store";
import { checked, Fault } from "../tms/schemas";
import { cancelAutomation, enqueue } from "../jobs/queue";
import {
  language,
  pilotBrands,
  policyFor,
  terminal,
  transition,
  type State,
} from "./policy";
import type { Access, Accounts } from "./access";

export type Conversation = {
  collected?: Buffer | null;
  id: string;
  shipment_id: string;
  ndr_id: string;
  brand_id: string;
  awb: string;
  contact: string | null;
  version: number;
  operator_id: string | null;
  owner: "human" | "automation";
  state: State;
  reason: string;
  preferred: z.infer<typeof language> | null;
  language: z.infer<typeof language> | null;
  confirmation: string | null;
  reminder_at: Date | null;
  outreach_at: Date | null;
  replied_at: Date | null;
  resolved_at: Date | null;
  escalation: string | null;
  origin: Date;
  latency_ms: number | null;
  open: boolean;
};
export const uuid = (id: string) => checked(z.uuid(), id).toLowerCase();

// Every publication, customer change and dispatch takes the same per-contact
// lock before the conversation row. This serializes STOP across different AWBs.
async function contactLock(db: PoolClient, s: Store, shipment: string) {
  const r = (
    await db.query(
      "SELECT contact FROM rescue.shipments WHERE tenant_id=$1 AND id=$2",
      [s.tenant, shipment],
    )
  ).rows[0];
  if (!r) throw new Fault("invalid");
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    s.tenant + ":" + (r.contact ?? shipment),
  ]);
  return r.contact as string | null;
}
export async function lock(
  db: PoolClient,
  s: Store,
  id: string,
  version?: number,
) {
  const row = (
    await db.query(
      "SELECT shipment_id FROM rescue.conversations WHERE tenant_id=$1 AND id=$2",
      [s.tenant, uuid(id)],
    )
  ).rows[0];
  if (!row) throw new Fault("invalid");
  const contact = await contactLock(db, s, row.shipment_id);
  const c = (
    await db.query<Conversation>(
      `SELECT c.*,s.contact,s.awb,n.status='open' AS open,coalesce(n.attempted_at,n.discovered_at) AS origin
 FROM rescue.conversations c JOIN rescue.shipments s ON (c.tenant_id,c.shipment_id)=(s.tenant_id,s.id)
 JOIN rescue.ndrs n ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id)
 WHERE c.tenant_id=$1 AND c.id=$2 FOR UPDATE OF c`,
      [s.tenant, id],
    )
  ).rows[0];
  if (
    !c ||
    contact !== c.contact ||
    (version !== undefined && c.version !== version)
  )
    throw new Fault("conflict");
  return c;
}
export async function suppressed(
  db: PoolClient,
  s: Store,
  sid: string,
  contact: string | null,
) {
  if (!contact) return true;
  return !!(
    await db.query(
      "SELECT 1 FROM rescue.opt_outs WHERE tenant_id=$1 AND contact IN ($2,$3)",
      [s.tenant, contact, "shipment:" + sid],
    )
  ).rowCount;
}
export async function allowed(
  db: PoolClient,
  s: Store,
  c: Conversation,
  automated = true,
) {
  if (
    !c.open ||
    terminal(c.state) ||
    (automated && (c.owner !== "automation" || c.state === "ESCALATED")) ||
    (await suppressed(db, s, c.shipment_id, c.contact))
  )
    throw new Fault("conflict");
  const brand = await policyFor(db, s, c.brand_id);
  if (!brand.active) throw new Fault("conflict");
  return brand;
}
export async function invalidate(
  db: PoolClient,
  s: Store,
  c: Conversation,
  now: Date,
) {
  if (!c.confirmation || c.state !== "AWAITING_CONFIRMATION") return;
  await db.query(
    "UPDATE rescue.confirmations SET status='invalidated',invalidated_at=$3 WHERE tenant_id=$1 AND id=$2 AND status='proposed'",
    [s.tenant, c.confirmation, now],
  );
  c.confirmation = null;
}
async function audit(
  db: PoolClient,
  s: Store,
  c: Conversation,
  kind: string,
  from: State | null,
  at: Date,
  operator?: string,
  detail?: string,
) {
  const eid = randomUUID();
  await db.query(
    `INSERT INTO rescue.conversation_events(id,tenant_id,conversation_id,version,kind,old_state,new_state,operator_id,detail,at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      eid,
      s.tenant,
      c.id,
      c.version,
      kind,
      from,
      c.state,
      operator,
      detail ? s.protect(JSON.stringify(detail), "event:" + eid) : null,
      at,
    ],
  );
  await event(db, s.tenant, c.shipment_id, kind, "conversation:" + eid, c.id);
}
export async function change(
  db: PoolClient,
  s: Store,
  c: Conversation,
  kind: string,
  now: Date,
  to?: State,
  operator?: string,
  detail?: string,
) {
  const from = c.state;
  if (to) {
    transition(from, to);
    if (from === "AWAITING_CONFIRMATION" && to !== "EXECUTING_ACTION")
      await invalidate(db, s, c, now);
    if (to === "RESOLVED") {
      const proof = await db.query(
        `SELECT 1 FROM rescue.action_ledger a JOIN rescue.confirmations p ON (p.tenant_id,p.id,p.shipment_id)=(a.tenant_id,a.confirmation,a.shipment_id)
 WHERE p.tenant_id=$1 AND p.conversation_id=$2 AND p.id=$3 AND p.status='accepted' AND a.state='SUCCEEDED' AND a.kind=p.kind AND a.digest=p.digest`,
        [s.tenant, c.id, c.confirmation],
      );
      if (!proof.rowCount) throw new Fault("conflict");
      c.resolved_at = now;
    }
    c.state = to;
  }
  if (
    terminal(c.state) ||
    c.owner === "human" ||
    c.state === "ESCALATED" ||
    c.replied_at
  )
    await cancelAutomation(db, s, c.id, kind === "no_reply");
  const update = await db.query(
    `UPDATE rescue.conversations SET state=$4,version=version+1,owner=$5,operator_id=$6,confirmation=$7,
 language=$8,outreach_at=$9,reminder_at=$10,replied_at=$11,resolved_at=$12,escalation=$13,latency_ms=$14,updated_at=$15
 WHERE tenant_id=$1 AND id=$2 AND version=$3`,
    [
      s.tenant,
      c.id,
      c.version,
      c.state,
      c.owner,
      c.operator_id,
      c.confirmation,
      c.language,
      c.outreach_at,
      c.reminder_at,
      c.replied_at,
      c.resolved_at,
      c.escalation,
      c.latency_ms,
      now,
    ],
  );
  if (!update.rowCount) throw new Fault("conflict");
  c.version++;
  await audit(db, s, c, kind, from, now, operator, detail);
}
export async function initialize(
  s: Store,
  ndrId: string,
  now: Date,
  invite = true,
) {
  return transaction(s.pool, async (db) => {
    const n = (
      await db.query(
        `SELECT n.*,coalesce(n.attempted_at,n.discovered_at) AS origin FROM rescue.ndrs n
 WHERE tenant_id=$1 AND id=$2 AND status='open' FOR SHARE`,
        [s.tenant, uuid(ndrId)],
      )
    ).rows[0];
    if (!n) return null;
    const contact = await contactLock(db, s, n.shipment_id);
    if (await suppressed(db, s, n.shipment_id, contact)) return null;
    const brand = (
      await db.query(
        `INSERT INTO rescue.brands(tenant_id,name,actions) VALUES($1,$2,$3::text[])
 ON CONFLICT(tenant_id,name) DO UPDATE SET name=excluded.name RETURNING id,active`,
        [
          s.tenant,
          n.brand ?? "Default",
          pilotBrands.includes(n.brand) ||
          (!n.brand && process.env.ALLOW_UNBRANDED === "true")
            ? ["reattempt", "address", "payment-mode", "rto"]
            : [],
        ],
      )
    ).rows[0];
    if (!brand.active) return null;
    const created = await db.query<Conversation>(
      `INSERT INTO rescue.conversations(tenant_id,shipment_id,ndr_id,brand_id,reason,preferred,created_at,updated_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$7) ON CONFLICT(tenant_id,ndr_id) DO NOTHING RETURNING *`,
      [s.tenant, n.shipment_id, n.id, brand.id, n.reason, n.preferred, now],
    );
    const c = created.rows[0];
    if (!c)
      return (
        await db.query<{ id: string }>(
          "SELECT id FROM rescue.conversations WHERE tenant_id=$1 AND ndr_id=$2",
          [s.tenant, n.id],
        )
      ).rows[0].id;
    await audit(db, s, c, "initialized", null, now);
    if (invite) await generate(db, s, c);
    await enqueue(db, s, "outreach", now, c.id);
    await enqueue(
      db,
      s,
      "overdue",
      new Date(n.origin.getTime() + 1800000),
      c.id,
    );
    return c.id;
  });
}
type Sender = "customer" | "operator" | "agent";
export async function duplicate(
  db: PoolClient,
  s: Store,
  c: Conversation,
  role: Sender,
  request: string,
  text: string,
) {
  const old = (
    await db.query(
      "SELECT id,content FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 AND sender=$3 AND request_id=$4",
      [s.tenant, c.id, role, uuid(request)],
    )
  ).rows[0];
  if (!old) return false;
  if (s.recover(old.content, "msg:" + c.id + ":" + old.id) !== text)
    throw new Fault("conflict");
  return true;
}
export async function append(
  db: PoolClient,
  s: Store,
  c: Conversation,
  role: Sender,
  request: string,
  text: string,
  at: Date,
) {
  const mid = randomUUID();
  await db.query(
    `INSERT INTO rescue.messages(id,tenant_id,conversation_id,sender,request_id,content,status,at,operator_id,seq)
 SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce(max(seq),0)+1 FROM rescue.messages WHERE tenant_id=$2 AND conversation_id=$3`,
    [
      mid,
      s.tenant,
      c.id,
      role,
      uuid(request),
      s.protect(JSON.stringify(text), "msg:" + c.id + ":" + mid),
      role === "customer" ? "received" : "published",
      at,
      role === "operator" ? c.operator_id : null,
    ],
  );
  if (role === "customer")
    await event(
      db,
      s.tenant,
      c.shipment_id,
      "customer_message",
      "conversation:received:" + mid,
      c.id,
    );
}
export async function history(accounts: Accounts, id: string, access: Access) {
  const s = accounts.store;
  return transaction(s.pool, async (db) => {
    const cid = uuid(id);
    if ("customer" in access) await accounts.customer(db, cid, access.customer);
    else await accounts.operator(db, access.session);
    const rows = await db.query(
      "SELECT id,sender,seq,content,at FROM rescue.messages WHERE tenant_id=$1 AND conversation_id=$2 ORDER BY seq",
      [s.tenant, cid],
    );
    return rows.rows.map(({ id, sender, seq, content, at }) => ({
      sender,
      seq,
      at,
      text: s.recover(content, "msg:" + cid + ":" + id),
    }));
  });
}
