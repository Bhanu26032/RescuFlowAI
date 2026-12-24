import "server-only";
import { randomUUID, createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { transaction, event, type Store } from "../db/store";
import { getFoundation } from "../config/server";
import { Fault } from "../tms/schemas";
import type { Accounts } from "./access";
import { allowed, lock, type Conversation } from "./records";

// Reconstruct only for an authorized request. The event stores a random nonce,
// never the URL. The tenant secret is also required to derive the invitation.
function invitation(s: Store, id: string, nonce: string) {
  const raw = Buffer.from(
    s.digest("invitation:" + id + ":" + nonce),
    "hex",
  ).toString("base64url");
  return { raw, hash: createHash("sha256").update(raw).digest("hex") };
}
export async function generate(
  db: PoolClient,
  s: Store,
  c: Conversation,
  operator?: string,
) {
  const cfg = getFoundation();
  if (!cfg.success) throw new Fault("invalid");
  const nonce = "conversation:invitation:" + randomUUID();
  const { raw, hash } = invitation(s, c.id, nonce);
  await db.query(
    "INSERT INTO rescue.customer_tokens(tenant_id,conversation_id,digest,expires) VALUES($1,$2,$3,clock_timestamp()+$4*interval '1 minute')",
    [s.tenant, c.id, hash, cfg.data.INVITATION_MINUTES],
  );
  await event(
    db,
    s.tenant,
    c.shipment_id,
    operator ? "invitation_regenerated" : "invitation_generated",
    nonce,
    c.id,
  );
  return raw;
}
export async function manageInvitation(
  accounts: Accounts,
  session: string,
  id: string,
  version: number,
  mode: "issue" | "rotate" | "revoke" | "distributed" | "open",
  request: string,
  sandbox = false,
) {
  const s = accounts.store;
  return transaction(s.pool, async (db) => {
    const actor = await accounts.operator(db, session);
    const c = await lock(db, s, id, mode === "revoke" ? undefined : version);
    const sandboxOpen = sandbox && mode === "open" && c.owner === "automation";
    if (actor.role === "operator" && c.operator_id !== actor.id && !sandboxOpen)
      throw new Fault("invalid");
    if (mode === "open" && !c.outreach_at) throw new Fault("conflict");
    if (
      (
        await db.query(
          "SELECT 1 FROM rescue.evaluator_credentials WHERE tenant_id=$1 AND conversation_id=$2",
          [s.tenant, id],
        )
      ).rowCount
    )
      throw new Fault("conflict");
    const key = "conversation:invite-" + mode + ":" + actor.id + ":" + request;
    if (
      (
        await db.query(
          "SELECT 1 FROM rescue.shipment_events WHERE tenant_id=$1 AND shipment_id=$2 AND event_key=$3",
          [s.tenant, c.shipment_id, key],
        )
      ).rowCount
    )
      throw new Fault("conflict");
    if (mode !== "revoke") await allowed(db, s, c, false);
    if (mode === "rotate" || mode === "revoke") {
      await db.query(
        "UPDATE rescue.customer_tokens SET revoked_at=clock_timestamp() WHERE tenant_id=$1 AND conversation_id=$2 AND revoked_at IS NULL",
        [s.tenant, id],
      );
    }
    let raw: string | undefined;
    if (mode === "rotate") raw = await generate(db, s, c, actor.id);
    if (mode === "issue" || mode === "distributed" || mode === "open") {
      const nonce = (
        await db.query(
          "SELECT event_key FROM rescue.shipment_events WHERE tenant_id=$1 AND shipment_id=$2 AND correlation=$3 AND kind IN ('invitation_generated','invitation_regenerated') ORDER BY id DESC LIMIT 1",
          [s.tenant, c.shipment_id, id],
        )
      ).rows[0]?.event_key;
      const link = nonce ? invitation(s, id, nonce) : undefined;
      const active =
        link &&
        (
          await db.query(
            "SELECT 1 FROM rescue.customer_tokens WHERE tenant_id=$1 AND conversation_id=$2 AND digest=$3 AND expires>clock_timestamp() AND revoked_at IS NULL FOR SHARE",
            [s.tenant, id, link.hash],
          )
        ).rowCount;
      if (link && active) {
        if (mode !== "distributed") raw = link.raw;
      } else if (mode === "open") {
        raw = await generate(db, s, c, actor.id);
      } else {
        throw new Fault("conflict");
      }
    }
    await event(db, s.tenant, c.shipment_id, "invitation_" + mode, key, c.id);
    return raw;
  });
}
