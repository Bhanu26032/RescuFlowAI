import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { event, Store, transaction } from "../db/store";
import { type Action, checked, command, Fault, id, validate } from "./schemas";

type State = "PENDING" | "IN_PROGRESS" | "SUCCEEDED" | "UNCERTAIN" | "FAILED";
type Entry = {
  conversation_id?: string | null;
  id: string;
  shipment_id: string;
  confirmation: string;
  idem: string;
  payload: Buffer;
  state: State;
  attempts: number;
  digest: string;
  awb: string;
  contact: string | null;
  kind: Action["kind"];
};
export class Executor {
  constructor(
    private store: Store,
    private authorizeAttempt?: (
      db: PoolClient,
      confirmation: string,
    ) => Promise<void>,
  ) {}
  // A confirmation belongs to one immutable decision, not to a transport attempt.
  async submit(awb: string, confirmation: string, action: Action) {
    await transaction(this.store.pool, (db) =>
      this.prepare(db, awb, confirmation, action),
    );
    return this.run(confirmation, false);
  }
  async prepare(
    db: PoolClient,
    awb: string,
    confirmation: string,
    action: Action,
  ) {
    const s = this.store;
    const parsed = checked(command, action);
    checked(id, awb);
    confirmation = checked(z.uuid(), confirmation).toLowerCase();
    const json = JSON.stringify(parsed);
    const digest = s.digest(awb + ":" + json);
    const shipment = await db.query(
      "SELECT id,contact FROM rescue.shipments WHERE tenant_id=$1 AND awb=$2 FOR UPDATE",
      [s.tenant, awb],
    );
    if (!shipment.rowCount) throw new Fault("invalid");
    const { id: sid, contact } = shipment.rows[0];
    const previous = await db.query(
      "SELECT digest FROM rescue.action_ledger WHERE tenant_id=$1 AND confirmation=$2",
      [s.tenant, confirmation],
    );
    if (previous.rowCount) {
      if (previous.rows[0].digest !== digest) throw new Fault("conflict");
      return;
    }
    validate(parsed, s.tms.time.now());
    const record = await db.query(
      `INSERT INTO rescue.action_ledger(tenant_id,shipment_id,confirmation,kind,payload,digest)
 VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [
        s.tenant,
        sid,
        confirmation,
        parsed.kind,
        s.protect(json, confirmation),
        digest,
      ],
    );
    const aid = record.rows[0].id;
    await event(db, s.tenant, sid, "action_requested", aid, aid);
    if (parsed.kind === "opt-out") {
      await db.query(
        "INSERT INTO rescue.opt_outs(tenant_id,contact) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [s.tenant, contact ?? "shipment:" + sid],
      );
      await event(db, s.tenant, sid, "opt_out_recorded", aid + ":stop", aid);
    }
  }
  async pending() {
    const s = this.store;
    return transaction(
      s.pool,
      async (db) =>
        (
          await db.query(
            `SELECT confirmation,state,kind FROM rescue.action_ledger WHERE tenant_id=$1 AND
 (state IN ('PENDING','UNCERTAIN') OR (state='IN_PROGRESS' AND expires<=now())) ORDER BY created_at`,
            [s.tenant],
          )
        ).rows,
    );
  }
  async resume(
    confirmation: string,
    proofOnlyAfterAttempt = false,
  ): Promise<State> {
    return this.run(confirmation, true, proofOnlyAfterAttempt);
  }
  private async run(
    confirmation: string,
    recovery: boolean,
    proofOnlyAfterAttempt = false,
  ): Promise<State> {
    const s = this.store;
    const lease = randomUUID();
    const entry = await transaction(s.pool, async (db) => {
      const result = await db.query<Entry>(
        `UPDATE rescue.action_ledger a SET state='IN_PROGRESS',lease=$3,expires=now()+interval '120 seconds',updated_at=now()
 FROM rescue.shipments s WHERE (s.tenant_id,s.id)=(a.tenant_id,a.shipment_id)
 AND a.tenant_id=$1 AND a.confirmation=$2 AND (a.state='PENDING' OR
 ($4::boolean AND (a.state='UNCERTAIN' OR (a.state='IN_PROGRESS' AND a.expires<=now()))))
 RETURNING a.*,s.awb,s.contact`,
        [s.tenant, confirmation, lease, recovery],
      );
      if (!result.rowCount) {
        const old = await db.query<{ state: State }>(
          "SELECT state FROM rescue.action_ledger WHERE tenant_id=$1 AND confirmation=$2",
          [s.tenant, confirmation],
        );
        if (!old.rowCount) throw new Fault("invalid");
        return old.rows[0].state;
      }
      const row = result.rows[0];
      // Conversation-bound mutations may only run through the job dispatch gate.
      if (row.conversation_id && !this.authorizeAttempt)
        throw new Fault("conflict");
      await event(
        db,
        s.tenant,
        row.shipment_id,
        "execution_started",
        lease,
        row.id,
      );
      return row;
    });
    if (typeof entry === "string") return entry;
    const { id: aid, shipment_id: sid, awb, idem, kind } = entry;
    const action = checked(
      command,
      s.recover(entry.payload, entry.confirmation),
    );
    if (
      s.digest(awb + ":" + JSON.stringify(action)) !== entry.digest ||
      kind !== action.kind
    )
      throw new Fault("storage");
    const args = [s.tenant, aid, lease];
    const record = async (label: string, sequence = 0) => {
      await transaction(s.pool, async (db) => {
        if (label === "attempt" && kind !== "opt-out")
          await this.authorizeAttempt?.(db, confirmation);
        const result = await db.query(
          `UPDATE rescue.action_ledger SET attempts=attempts+$4,updated_at=now()
 WHERE tenant_id=$1 AND id=$2 AND lease=$3 AND expires>now() RETURNING attempts`,
          [...args, label === "attempt" ? 1 : 0],
        );
        if (!result.rowCount) throw new Fault("conflict");
        const count = result.rows[0].attempts;
        await event(
          db,
          s.tenant,
          sid,
          label,
          lease + ":" + label + ":" + count + ":" + sequence,
          aid,
        );
      });
    };
    const finish = async (
      state: State,
      code?: string,
      reference?: string,
      reconciled = false,
    ) => {
      await transaction(s.pool, async (db) => {
        const update = await db.query(
          `UPDATE rescue.action_ledger SET state=$4,error_code=$5,result_ref=$6,lease=NULL,expires=NULL,updated_at=now()
 WHERE tenant_id=$1 AND id=$2 AND lease=$3`,
          [...args, state, code, reference ? s.digest(reference) : null],
        );
        if (!update.rowCount) throw new Fault("conflict");
        if (reconciled)
          await event(
            db,
            s.tenant,
            sid,
            "reconciliation_completed",
            lease + ":proof",
            aid,
          );
        if (code === "unserviceable")
          await event(
            db,
            s.tenant,
            sid,
            "serviceability_rejected",
            aid + ":pin",
            aid,
          );
        await event(
          db,
          s.tenant,
          sid,
          "action_" + state.toLowerCase(),
          lease + ":" + state,
          aid,
        );
        // The scoped payment-mode receipt proves PREPAID_PENDING. A timeline
        // reconciliation alone proves acceptance, not the current payment state.
        if (state === "SUCCEEDED" && kind === "payment-mode" && !reconciled) {
          await event(
            db, s.tenant, sid, "payment_awaiting", "payment-awaiting:" + aid, aid,
          );
        }
        if (state === "SUCCEEDED" && kind === "opt-out")
          await db.query(
            "UPDATE rescue.opt_outs SET synced=true WHERE tenant_id=$1 AND contact=$2",
            [s.tenant, entry.contact ?? "shipment:" + sid],
          );
      });
      return state;
    };
    let review = 0;
    const evidence = async () => {
      await record("reconciliation_attempted", ++review);
      try {
        const matches = (await s.tms.shipment(awb)).timeline
          ?.filter((x) => "idempotency_key" in x)
          .filter((x) => x.idempotency_key === idem);
        if (!matches?.length) return;
        if (
          matches.some((x) => !x.success || x.action !== kind) ||
          new Set(matches.map((x) => x.reference).filter(Boolean)).size > 1
        )
          return null;
        return matches[0];
      } catch {
        return undefined;
      }
    };
    if (entry.attempts > 0) {
      const prior = await evidence();
      if (prior) return finish("SUCCEEDED", undefined, prior.reference, true);
      if (prior === null || proofOnlyAfterAttempt)
        return finish("UNCERTAIN", "review");
    }
    let attempts = entry.attempts;
    let response;
    try {
      response = await s.tms.dispatch(awb, action, idem, async (step) => {
        await record(
          step === "transient"
            ? "transient_failure"
            : step === "retry"
              ? "retry_scheduled"
              : step,
        );
        if (step === "attempt") attempts++;
      });
    } catch (error) {
      const code = error instanceof Fault ? error.code : "storage";
      // A write conflict alone cannot tell us whether a booking exists.
      const conflict = error instanceof Fault && error.status === 409;
      const definitive =
        attempts === 0 ||
        (!conflict &&
          attempts === 1 &&
          entry.attempts === 0 &&
          ["auth", "rejected"].includes(code));
      if (definitive && kind !== "opt-out") return finish("FAILED", code);
      await record("write_uncertain");
      const proof = await evidence();
      if (proof) return finish("SUCCEEDED", undefined, proof.reference, true);
      return finish("UNCERTAIN", code);
    }
    return finish("SUCCEEDED", undefined, response.reference);
  }
}
