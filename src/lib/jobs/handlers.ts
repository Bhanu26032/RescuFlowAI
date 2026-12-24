import "server-only";
import { reconcileOne } from "./outcomes";

import { getFoundation } from "../config/server";
import { say } from "../ai/copy";
import type { Brand } from "../ai/provider";
import { Store, transaction } from "../db/store";
import { Executor } from "../tms/actions";
import { Fault } from "../tms/schemas";
import {
  allowed,
  append,
  change,
  initialize,
  lock,
  suppressed,
} from "../conversations/records";
import { policyFor, safeOutbound, terminal } from "../conversations/policy";
import { enqueue, owns, Queue, type Job, type Result } from "./queue";

type Draft = (input: {
  id: string;
  brand: Brand;
  kind: "outreach" | "reminder";
  language: string;
  reason: string;
  tone: string;
  opening: "standard" | "brief";
}) => Promise<string>;
export class Handlers {
  readonly queue: Queue;
  constructor(
    readonly store: Store,
    readonly clock = () => new Date(),
    private draft?: Draft,
  ) {
    this.queue = new Queue(store, clock);
  }
  async step(polling = true, target?: string) {
    const j = await this.queue.claim(polling, target);
    if (!j) return false;
    try {
      await this.queue.finish(j, await this.run(j));
    } catch (e) {
      await this.queue.finish(j, "retry", e);
    }
    return true;
  }
  async run(j: Job): Promise<Result> {
    const s = this.store;
    if (!(await transaction(s.pool, (db) => owns(db, s, j, this.clock()))))
      return "done";
    if (j.kind === "poll_open" || j.kind === "poll_closed") {
      const status = j.kind === "poll_open" ? "open" : "closed";
      await s.poll(status, undefined, true);
      if (status === "open" && getFoundation().data?.WORKER_POLLING)
        await reconcileOne(s);
      return transaction(s.pool, async (db) => {
        const checkpoint = (
          await db.query(
            "SELECT due,lease,expires FROM rescue.sync_checkpoints WHERE tenant_id=$1 AND status=$2",
            [s.tenant, status],
          )
        ).rows[0];
        // Give customer actions the first chance at the next shared quota slot.
        return new Date(
          Math.max(
            this.clock().getTime() + 3000,
            (checkpoint.lease ? checkpoint.expires : checkpoint.due).getTime(),
          ),
        );
      });
    }
    if (j.kind === "initialize") {
      await initialize(s, j.ndr_id!, this.clock());
      return "done";
    }
    if (j.kind === "action" || j.kind === "opt_out") return this.execute(j);
    return this.message(j);
  }
  private async message(j: Job): Promise<Result> {
    const s = this.store;
    const settings = getFoundation();
    if (!settings.success) throw new Fault("invalid");
    const { REMINDER_DELAY_MINUTES, ESCALATION_DELAY_MINUTES } = settings.data;
    const input = await transaction(s.pool, async (db) => {
      const c = await lock(db, s, j.conversation_id!);
      const now = this.clock();
      if (
        !(await owns(db, s, j, now)) ||
        terminal(c.state) ||
        c.owner === "human" ||
        c.replied_at ||
        !c.open ||
        (await suppressed(db, s, c.shipment_id, c.contact))
      )
        return;
      if (j.kind === "overdue") {
        if (
          !c.outreach_at &&
          !(
            await db.query(
              "SELECT 1 FROM rescue.conversation_events WHERE tenant_id=$1 AND conversation_id=$2 AND kind='outreach_overdue'",
              [s.tenant, c.id],
            )
          ).rowCount
        )
          await change(db, s, c, "outreach_overdue", now);
        return;
      }
      if (j.kind === "escalate") {
        if (c.state === "AWAITING_REPLY" && c.reminder_at) {
          c.escalation = "no_reply";
          await change(db, s, c, "no_reply", now, "ESCALATED");
        }
        return;
      }
      if (
        j.kind === "reminder"
          ? c.state !== "AWAITING_REPLY" || !c.outreach_at || c.reminder_at
          : c.state !== "NEW" || c.outreach_at
      )
        return;
      const brand = await policyFor(db, s, c.brand_id);
      if (!brand.active) return;
      const preferred = c.language ?? c.preferred ?? "en";
      const language = brand.languages.includes(preferred)
        ? preferred
        : brand.languages[0];
      return {
        language,
        reason: c.reason,
        tone: brand.tone,
        opening: brand.opening,
        version: c.version,
        policy: JSON.stringify(brand),
        brand,
      };
    });
    if (!input) return "done";
    if (!this.draft) return "waiting";
    // Generating text outside locks is safe. Publication is the committed inbox row.
    const text = safeOutbound(
      await this.draft({
        id: j.conversation_id!,
        brand: input.brand,
        kind: j.kind === "outreach" ? "outreach" : "reminder",
        language: input.language,
        reason: input.reason,
        tone: input.tone,
        opening: input.opening,
      }),
    );
    return transaction(s.pool, async (db) => {
      const c = await lock(db, s, j.conversation_id!);
      const now = this.clock();
      if (
        !(await owns(db, s, j, now)) ||
        c.replied_at ||
        c.owner === "human" ||
        terminal(c.state)
      )
        return "done";
      if (
        c.version !== input.version ||
        JSON.stringify(await allowed(db, s, c)) !== input.policy
      )
        throw new Fault("conflict");
      await append(db, s, c, "agent", j.id, text, now);
      if (j.kind === "outreach") {
        c.outreach_at = now;
        c.latency_ms = Math.max(0, now.getTime() - c.origin.getTime());
        await change(
          db,
          s,
          c,
          c.latency_ms > 1800000 ? "outreach_late" : "outreach",
          now,
          "AWAITING_REPLY",
        );
        await enqueue(
          db,
          s,
          "reminder",
          new Date(+now + REMINDER_DELAY_MINUTES * 60000),
          c.id,
        );
      } else {
        c.reminder_at = now;
        await change(db, s, c, "reminder", now);
        await enqueue(
          db,
          s,
          "escalate",
          new Date(+now + ESCALATION_DELAY_MINUTES * 60000),
          c.id,
        );
      }
      return "done" as const;
    });
  }
  private async execute(j: Job): Promise<Result> {
    const s = this.store,
      ref = j.correlation!;
    const executor = new Executor(s, async (db, confirmation) => {
      const c = await lock(db, s, j.conversation_id!);
      const brand = await allowed(db, s, c);
      if (
        !(await owns(db, s, j, this.clock())) ||
        c.confirmation !== confirmation ||
        c.state !== "EXECUTING_ACTION"
      )
        throw new Fault("conflict");
      const proof = await db.query(
        `SELECT p.kind FROM rescue.confirmations p JOIN rescue.action_ledger a
 ON (p.tenant_id,p.shipment_id,p.id,p.kind,p.digest)=(a.tenant_id,a.shipment_id,a.confirmation,a.kind,a.digest)
 WHERE p.tenant_id=$1 AND p.conversation_id=$2 AND p.id=$3 AND p.status='accepted'
 AND a.conversation_id=p.conversation_id AND p.version+1=$4`,
        [s.tenant, c.id, confirmation, c.version],
      );
      if (
        !proof.rowCount ||
        !brand.actions.includes(proof.rows[0].kind) ||
        (proof.rows[0].kind === "payment-mode" && c.reason !== "COD_NOT_READY")
      )
        throw new Fault("conflict");
    });
    const state = await executor.resume(ref, j.kind === "action");
    if (state === "IN_PROGRESS" || state === "PENDING")
      throw new Fault("conflict");
    if (j.kind === "opt_out") {
      if (state !== "SUCCEEDED") throw new Fault("transient");
      return "done";
    }
    return transaction(s.pool, async (db) => {
      const c = await lock(db, s, j.conversation_id!);
      if (
        terminal(c.state) ||
        c.confirmation !== ref ||
        !["EXECUTING_ACTION", "ACTION_UNCERTAIN"].includes(c.state)
      )
        return "done" as const;
      const now = this.clock();
      if (
        c.collected &&
        c.owner === "automation" &&
        c.open &&
        !(await suppressed(db, s, c.shipment_id, c.contact))
      ) {
        const brand = await policyFor(db, s, c.brand_id);
        if (brand.active) {
          const kind = (
            await db.query(
              "SELECT kind FROM rescue.confirmations WHERE tenant_id=$1 AND id=$2",
              [s.tenant, ref],
            )
          ).rows[0].kind;
          const l = c.language ?? c.preferred ?? "en";
          if (c.state === "EXECUTING_ACTION" || state === "SUCCEEDED")
            await append(
              db,
              s,
              c,
              "agent",
              state === "SUCCEEDED" ? ref : j.id,
              say(
                brand.languages.includes(l) ? l : brand.languages[0],
                state === "SUCCEEDED"
                  ? kind === "payment-mode"
                    ? "paidMode"
                    : "done"
                  : state === "FAILED"
                    ? "human"
                    : "uncertain",
              ),
              now,
            );
        }
      }
      if (state === "UNCERTAIN") {
        if (c.state === "EXECUTING_ACTION") {
          c.escalation = "uncertain";
          await change(db, s, c, "uncertain", now, "ACTION_UNCERTAIN");
        }
        return "waiting" as const;
      }
      if (state === "FAILED") c.escalation = "write_failed";
      else c.escalation = null;
      await change(
        db,
        s,
        c,
        state === "SUCCEEDED" ? "verified_write" : "write_failed",
        now,
        state === "SUCCEEDED" ? "RESOLVED" : "ESCALATED",
      );
      return "done" as const;
    });
  }
}
