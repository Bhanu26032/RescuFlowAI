import "server-only";
import { z } from "zod";
import type { Pool } from "pg";
import { getFeature, getFoundation } from "../config/server";
import { initialize } from "../conversations/records";
import { content } from "../conversations/policy";
import { SharedBudget, Store, openDatabase, transaction } from "../db/store";
import { Tms } from "../tms/client";
import { Fault, id } from "../tms/schemas";
import { Agent } from "./agent";
import { configured } from "./provider";

let pool: Pool | undefined;
const start = z.strictObject({
  awb: id,
  tms_api_key: z.string().regex(/^[!-~]{1,4096}$/),
});
const reply = z.strictObject({ text: content });
function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
async function processRequest(req: Request, handle?: string) {
  if (Number(req.headers.get("content-length")) > 32768)
    return json({ error: "invalid" }, 413);
  const body = await req.json().catch(() => null);
  const first = start.safeParse(body),
    next = reply.safeParse(body);
  if (
    handle === undefined
      ? !first.success
      : !next.success || !/^[\w-]{43}$/.test(handle)
  )
    return json({ error: "invalid" }, 400);
  const secret = getFeature("security").APP_ENCRYPTION_KEY;
  const db = (pool ??= openDatabase());
  await db.query(
    "DELETE FROM rescue.evaluator_credentials WHERE expires<=clock_timestamp()",
  );
  if (handle === undefined && first.success) {
    const { awb, tms_api_key: key } = first.data;
    const tms = new Tms(key, new SharedBudget(db));
    const provider = configured();
    if (!provider) throw new Fault("transient");
    const items = await tms.lookup(awb, undefined, true);
    if (items.length !== 1) throw new Fault("conflict");
    await tms.shipment(awb);
    const s = await Store.bind(db, tms, secret);
    const nid = await transaction(db, async (client) => {
      await s.save(client, items[0], "open");
      return (
        await client.query(
          "SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2",
          [s.tenant, items[0].ndr_id],
        )
      ).rows[0].id;
    });
    const cid = await initialize(s, nid, new Date());
    if (!cid) throw new Fault("conflict");
    const agent = new Agent(s, provider);
    const text = await agent.complete(cid, "outreach");
    const conversation_id = await agent.service.accounts.retainEvaluator(
      cid,
      key,
    );
    return json({ conversation_id, messages: [{ text }] });
  }
  if (!handle || !next.success) throw new Fault("invalid");
  const { store, conversationId: cid } = await Store.evaluator(
    db,
    handle,
    secret,
  );
  const agent = new Agent(store, configured());
  const token = await agent.service.accounts.issueCustomer(cid, 180);
  try {
    const messages = await agent.respond(cid, token, next.data.text);
    return json({ messages: messages.map((text) => ({ text })) });
  } finally {
    await agent.service.accounts.revoke({ customer: token });
  }
}
export async function evaluate(req: Request, handle?: string) {
  const cfg = getFoundation();
  if (!cfg.success || !cfg.data.ENABLE_EVAL_API)
    return json({ error: "disabled" }, 404);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      processRequest(req, handle),
      new Promise<Response>((resolve) => {
        timer = setTimeout(
          () => resolve(json({ error: "outcome_unverified" }, 504)),
          95000,
        );
      }),
    ]);
  } catch (e) {
    if (e instanceof Fault && e.code === "invalid")
      return json({ error: "invalid" }, 400);
    if (e instanceof Fault && e.code === "conflict")
      return json({ error: "conflict" }, 409);
    return json({ error: "outcome_unverified" }, 503);
  } finally {
    clearTimeout(timer);
  }
}
