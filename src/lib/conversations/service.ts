import "server-only";
import { randomUUID } from "node:crypto";
import { affirmative, hasPaymentCredentials, timeAcceptance } from "../security/gateway";
import { say } from "../ai/copy";
import { z } from "zod";
import { Store, transaction, event } from "../db/store";
import type { PoolClient } from "pg";
import { Executor } from "../tms/actions";
import { type Action, checked, Fault, validate } from "../tms/schemas";
import { enqueue } from "../jobs/queue";
import { Accounts } from "./access";
import {
  canResumeAfterSilence,
  content,
  explicitStop,
  language,
  policyFor,
  safeOutbound,
  terminal,
} from "./policy";
import {
  allowed,
  append,
  change,
  duplicate,
  lock,
  uuid,
  suppressed,
} from "./records";
import type { Conversation } from "./records";
export type CustomerView = {
  version: number;
  proposal: string | null;
  command?: "help" | "change" | "confirm";
  language?: z.infer<typeof language>;
};

// The dispatch gate holds the same conversation lock when recording attempts.
// Once an attempt exists, leave its outcome to the ledger and reconciliation.
async function withdrawUnsent(
  db: PoolClient,
  s: Store,
  c: Conversation,
  now: Date,
) {
  if (c.state !== "EXECUTING_ACTION") return false;
  const args = [s.tenant, c.confirmation];
  const cancelled = await db.query(
    `UPDATE rescue.action_ledger SET state='FAILED',error_code='withdrawn',updated_at=now(),lease=NULL,expires=NULL
    WHERE tenant_id=$1 AND confirmation=$2 AND attempts=0 AND state IN ('PENDING','IN_PROGRESS')`,
    args,
  );
  if (!cancelled.rowCount) return false;
  await db.query(
    "UPDATE rescue.confirmations SET status='invalidated',invalidated_at=$3 WHERE tenant_id=$1 AND id=$2",
    [...args, now],
  );
  await db.query(
    `UPDATE rescue.scheduled_jobs SET status='cancelled',lease=NULL,expires=NULL,updated_at=now()
    WHERE tenant_id=$1 AND correlation=$2 AND kind='action'`,
    args,
  );
  c.confirmation = null;
  return true;
}

export class Conversations {
  readonly accounts: Accounts;
  constructor(
    readonly store: Store,
    readonly clock = () => new Date(),
  ) {
    this.accounts = new Accounts(store);
  }
  async receive(
    id: string,
    token: string,
    request: string,
    input: string,
    dialogue = false,
    view?: CustomerView,
  ) {
    const s = this.store,
      text = checked(content, input),
      recorded = hasPaymentCredentials(text) ? "[Payment credentials removed]" : text;
    return transaction(s.pool, async (db) => {
      await this.accounts.customer(db, id, token);
      const c = await lock(db, s, id);
      const lateReply = dialogue && canResumeAfterSilence(c);
      if (await duplicate(db, s, c, "customer", request, recorded)) return;
      const now = this.clock();
      if (explicitStop(text)) {
        if (c.state === "OPTED_OUT") return;
        const receipt =
          dialogue &&
          !terminal(c.state) &&
          c.owner === "automation" &&
          c.open &&
          !(await suppressed(db, s, c.shipment_id, c.contact));
        await append(db, s, c, "customer", request, recorded, now);
        const correlation = randomUUID();
        await new Executor(s).prepare(db, c.awb, correlation, {
          kind: "opt-out",
          body: {},
        });
        await enqueue(db, s, "opt_out", now, c.id, correlation);
        const affected = await db.query<{ id: string }>(
          `SELECT a.id FROM rescue.conversations a JOIN rescue.shipments h ON a.tenant_id=h.tenant_id AND a.shipment_id=h.id
 WHERE a.tenant_id=$1 AND (h.contact=$2 OR a.id=$3) AND a.state<>'OPTED_OUT' AND
 (a.id=$3 OR a.state NOT IN ('RESOLVED','CLOSED')) ORDER BY a.id`,
          [s.tenant, c.contact, c.id],
        );
        for (const row of affected.rows) {
          const other = row.id === c.id ? c : await lock(db, s, row.id);
          await withdrawUnsent(db, s, other, now);
          if (other === c) other.replied_at = now;
          await change(db, s, other, "stop", now, "OPTED_OUT");
        }
        if (receipt) {
          const b = await policyFor(db, s, c.brand_id);
          const lang = view?.language ?? c.language ?? c.preferred ?? "en";
          if (b.active)
            await append(
              db,
              s,
              c,
              "agent",
              request,
              say(b.languages.includes(lang) ? lang : b.languages[0], "stop"),
              now,
            );
        }
        return { kind: "opt_out" as const, ref: correlation };
      }
      if (view) {
        const ref =
          c.state === "AWAITING_CONFIRMATION" && c.confirmation
            ? s.digest("review:" + c.confirmation)
            : null;
        if (
          view.version !== c.version ||
          view.proposal !== ref ||
          ((view.command === "confirm" || view.command === "change") && !ref)
        )
          throw new Fault("conflict");
        if (view.command === "help" || view.command === "change") {
          const silenceHelp = view.command === "help" && lateReply;
          const brand = await allowed(db, s, c, !silenceHelp);
          if (
            !silenceHelp &&
            ![
              "NEW",
              "AWAITING_REPLY",
              "AWAITING_CONFIRMATION",
              "COLLECTING_DETAILS",
            ].includes(c.state)
          )
            throw new Fault("conflict");
          await append(db, s, c, "customer", request, recorded, now);
          c.replied_at = now;
          if (view.language && brand.languages.includes(view.language))
            c.language = view.language;
          if (view.command === "help") {
            c.escalation = "customer_request";
            await change(db, s, c, "human_escalation", now, silenceHelp ? undefined : "ESCALATED");
          } else
            await change(
              db,
              s,
              c,
              "proposal_replaced",
              now,
              "COLLECTING_DETAILS",
            );
          return;
        }
      }
      const consent =
        dialogue &&
        c.confirmation &&
        (affirmative(text) ||
          (timeAcceptance(text) &&
            (
              await db.query(
                "SELECT kind FROM rescue.confirmations WHERE tenant_id=$1 AND conversation_id=$2 AND id=$3",
                [s.tenant, c.id, c.confirmation],
              )
            ).rows[0]?.kind === "reattempt"));
      if (
        consent &&
        c.confirmation &&
        ["EXECUTING_ACTION", "ACTION_UNCERTAIN", "RESOLVED"].includes(c.state)
      )
        return { kind: "action" as const, ref: c.confirmation };
      const brand = await allowed(db, s, c, false);
      await append(db, s, c, "customer", request, recorded, now);
      c.replied_at = now;
      if (view?.language && brand.languages.includes(view.language))
        c.language = view.language;
      if (
        dialogue &&
        c.owner === "automation" &&
        c.state === "AWAITING_CONFIRMATION" &&
        c.confirmation &&
        consent
      ) {
        return {
          kind: "action" as const,
          ref: await this.acceptLocked(db, c, c.confirmation),
        };
      }
      const previousProposal = c.state === "AWAITING_CONFIRMATION";
      if (previousProposal)
        await event(
          db,
          s.tenant,
          c.shipment_id,
          "proposal_superseded",
          "supersede:" + c.confirmation,
          c.id,
        );
      const next =
        (await withdrawUnsent(db, s, c, now)) ||
        lateReply ||
        ["NEW", "AWAITING_REPLY", "AWAITING_CONFIRMATION"].includes(c.state)
          ? "COLLECTING_DETAILS"
          : undefined;
      if (lateReply) c.escalation = null;
      await change(db, s, c, lateReply ? "resumed_after_reply" : "reply", now, next);
      if (
        dialogue &&
        c.owner === "automation" &&
        c.state === "COLLECTING_DETAILS"
      )
        return {
          kind: "reply" as const,
          c,
          previousProposal,
          brand: await allowed(db, s, c),
        };
    });
  }
  async propose(id: string, version: number, action: Action) {
    const s = this.store;
    return transaction(s.pool, async (db) => {
      const c = await lock(db, s, id, version);
      return this.proposeLocked(db, c, action);
    });
  }
  async proposeLocked(db: PoolClient, c: Conversation, action: Action) {
    const s = this.store;
    const policy = await allowed(db, s, c);
    const now = this.clock();
    const parsed = validate(action, now.getTime());
    if (
      parsed.kind === "opt-out" ||
      !policy.actions.includes(parsed.kind) ||
      (parsed.kind === "payment-mode" && c.reason !== "COD_NOT_READY")
    )
      throw new Fault("invalid");
    if (c.state === "AWAITING_CONFIRMATION")
      await change(db, s, c, "proposal_replaced", now, "COLLECTING_DETAILS");
    if (c.state !== "COLLECTING_DETAILS") throw new Fault("conflict");
    const ref = randomUUID(),
      json = JSON.stringify(parsed);
    await db.query(
      `INSERT INTO rescue.confirmations(id,tenant_id,conversation_id,shipment_id,kind,payload,digest,version,created_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        ref,
        s.tenant,
        c.id,
        c.shipment_id,
        parsed.kind,
        s.protect(json, "proposal:" + ref),
        s.digest(c.awb + ":" + json),
        c.version + 1,
        now,
      ],
    );
    c.confirmation = ref;
    await change(db, s, c, "proposal", now, "AWAITING_CONFIRMATION");
    return ref;
  }
  async accept(id: string, token: string, confirmation: string) {
    const s = this.store,
      ref = uuid(confirmation);
    return transaction(s.pool, async (db) => {
      await this.accounts.customer(db, id, token);
      const c = await lock(db, s, id);
      return this.acceptLocked(db, c, ref);
    });
  }
  private async acceptLocked(db: PoolClient, c: Conversation, ref: string) {
    const s = this.store;
    const p = (
      await db.query(
        "SELECT * FROM rescue.confirmations WHERE tenant_id=$1 AND conversation_id=$2 AND id=$3 FOR UPDATE",
        [s.tenant, c.id, ref],
      )
    ).rows[0];
    if (!p || c.confirmation !== ref) throw new Fault("conflict");
    if (p.status === "accepted") return ref;
    if (
      p.status !== "proposed" ||
      c.state !== "AWAITING_CONFIRMATION" ||
      c.version !== p.version
    )
      throw new Fault("conflict");
    const policy = await allowed(db, s, c);
    const now = this.clock();
    const action = validate(
      s.recover(p.payload, "proposal:" + ref) as Action,
      now.getTime(),
    );
    if (
      action.kind === "opt-out" ||
      !policy.actions.includes(action.kind) ||
      (action.kind === "payment-mode" && c.reason !== "COD_NOT_READY") ||
      s.digest(c.awb + ":" + JSON.stringify(action)) !== p.digest
    )
      throw new Fault("conflict");
    await db.query(
      "UPDATE rescue.confirmations SET status='accepted',accepted_at=$3 WHERE tenant_id=$1 AND id=$2",
      [s.tenant, ref, now],
    );
    await new Executor(s).prepare(db, c.awb, ref, action);
    await db.query(
      "UPDATE rescue.action_ledger SET conversation_id=$3 WHERE tenant_id=$1 AND confirmation=$2",
      [s.tenant, ref, c.id],
    );
    await change(db, s, c, "accepted", now, "EXECUTING_ACTION");
    await enqueue(db, s, "action", now, c.id, ref);
    await event(
      db,
      s.tenant,
      c.shipment_id,
      "action_queued",
      "queue:" + ref,
      c.id,
    );
    return ref;
  }
  async detect(id: string, version: number, value: z.infer<typeof language>) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const c = await lock(db, s, id, version);
      const policy = await allowed(db, s, c);
      if (
        c.state !== "COLLECTING_DETAILS" ||
        !policy.languages.includes(checked(language, value))
      )
        throw new Fault("conflict");
      c.language = value;
      await change(db, s, c, "language", this.clock());
    });
  }
  async takeover(
    id: string,
    session: string,
    version: number,
    reason: string,
    assignTo?: string,
  ) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const actor = await this.accounts.operator(db, session);
      const c = await lock(db, s, id, version);
      await allowed(db, s, c, false);
      const target = assignTo ? uuid(assignTo) : actor.id;
      if (
        actor.role === "operator" &&
        (target !== actor.id || (c.operator_id && c.operator_id !== actor.id))
      )
        throw new Fault("invalid");
      if (
        !(
          await db.query(
            "SELECT 1 FROM rescue.operators WHERE tenant_id=$1 AND id=$2 AND active",
            [s.tenant, target],
          )
        ).rowCount
      )
        throw new Fault("invalid");
      c.owner = "human";
      c.operator_id = target;
      const withdrawn = await withdrawUnsent(db, s, c, this.clock());
      await change(
        db,
        s,
        c,
        "takeover",
        this.clock(),
        withdrawn || c.state === "AWAITING_CONFIRMATION"
          ? "COLLECTING_DETAILS"
          : undefined,
        actor.id,
        checked(content, reason),
      );
    });
  }
  async release(id: string, session: string, version: number) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const actor = await this.accounts.operator(db, session);
      const c = await lock(db, s, id, version);
      if (
        !c.operator_id ||
        (c.operator_id !== actor.id && actor.role === "operator") ||
        terminal(c.state) ||
        ["EXECUTING_ACTION", "ACTION_UNCERTAIN"].includes(c.state)
      )
        throw new Fault("conflict");
      await allowed(db, s, c, false);
      c.escalation = null;
      c.owner = "automation";
      c.operator_id = null;
      await change(
        db,
        s,
        c,
        "released",
        this.clock(),
        c.state === "COLLECTING_DETAILS" ? undefined : "COLLECTING_DETAILS",
        actor.id,
      );
    });
  }
  async human(
    id: string,
    session: string,
    request: string,
    input: string,
    version?: number,
  ) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const actor = await this.accounts.operator(db, session);
      const c = await lock(db, s, id);
      if (c.operator_id !== actor.id) throw new Fault("invalid");
      await allowed(db, s, c, false);
      const text = safeOutbound(input);
      if (await duplicate(db, s, c, "operator", request, text)) return;
      if (version !== undefined && version !== c.version)
        throw new Fault("conflict");
      const now = this.clock();
      await append(db, s, c, "operator", request, text, now);
      await change(db, s, c, "human_message", now, undefined, actor.id);
    });
  }
  async close(id: string, session: string, version: number) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const actor = await this.accounts.operator(db, session);
      const c = await lock(db, s, id, version);
      if (c.operator_id !== actor.id) throw new Fault("invalid");
      await change(db, s, c, "closed", this.clock(), "CLOSED", actor.id);
    });
  }
  async requestEvidence(id: string, session: string) {
    const s = this.store;
    await transaction(s.pool, async (db) => {
      const actor = await this.accounts.operator(db, session);
      const c = await lock(db, s, id);
      if (
        c.state !== "ACTION_UNCERTAIN" ||
        (actor.role === "operator" && actor.id !== c.operator_id)
      )
        throw new Fault("conflict");
      await db.query(
        `UPDATE rescue.scheduled_jobs SET status='ready',attempts=0,due=$4,updated_at=$4 WHERE tenant_id=$1
        AND conversation_id=$2 AND correlation=$3 AND kind='action' AND status='waiting'`,
        [s.tenant, c.id, c.confirmation, this.clock()],
      );
    });
  }
  async desk(session: string, id?: string) {
    const s = this.store;
    return transaction(s.pool, async (db) => {
      await this.accounts.operator(db, session);
      return (
        await db.query(
          `SELECT c.id,c.version,c.state,c.owner,c.operator_id,c.escalation,a.state AS action_state
 FROM rescue.conversations c LEFT JOIN rescue.action_ledger a ON a.tenant_id=c.tenant_id AND a.confirmation=c.confirmation
 WHERE c.tenant_id=$1 AND (c.id=$2 OR ($2 IS NULL AND c.state IN ('ESCALATED','ACTION_UNCERTAIN'))) ORDER BY c.updated_at`,
          [s.tenant, id ? uuid(id) : null],
        )
      ).rows;
    });
  }
}
