import "server-only";
import { z } from "zod";
import type { Pool } from "pg";
import { getFeature, getFoundation } from "../config/server";
import { initialize } from "../conversations/records";
import { content, explicitStop } from "../conversations/policy";
import { fingerprint } from "../conversations/access";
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
async function permit(db: Pool, bucket: string, max: number) {
  const result = await db.query(
    `INSERT INTO rescue.evaluator_limits AS limits VALUES($1,now(),1)
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN limits.started<=now()-interval '1 minute' THEN 1 ELSE limits.hits+1 END,
 started=CASE WHEN limits.started<=now()-interval '1 minute' THEN now() ELSE limits.started END RETURNING hits`,
    [bucket],
  );
  return result.rows[0].hits <= max;
}
async function processRequest(
  req: Request,
  handle: string | undefined,
  signal: AbortSignal,
) {
  const stream = req.body?.getReader();
  if (!stream) return json({ error: "invalid" }, 400);
  const bytes: Uint8Array[] = [];
  let size = 0;
  const cancel = () => {
    void stream.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      const part = await stream.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 32768) {
        cancel();
        return json({ error: "invalid" }, 413);
      }
      bytes.push(part.value);
    }
  } finally {
    signal.removeEventListener("abort", cancel);
  }
  signal.throwIfAborted();
  let body: unknown;
  try {
    body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(bytes)),
    );
  } catch {
    return json({ error: "invalid" }, 400);
  }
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
  const stop = next.success && explicitStop(next.data.text);
  if (
    !stop &&
    (!(await permit(db, "all", 600)) ||
      !(await permit(db, fingerprint(handle ?? first.data!.tms_api_key), 60)))
  )
    return json({ error: "rate_limited" }, 429);
  if (handle === undefined && first.success) {
    const { awb, tms_api_key: key } = first.data;
    const tms = new Tms(key, new SharedBudget(db));
    const provider = configured();
    if (!provider) throw new Fault("transient");
    await db.query(
      "DELETE FROM rescue.evaluator_credentials WHERE expires<=clock_timestamp()",
    );
    await db.query(
      "DELETE FROM rescue.evaluator_limits WHERE started<now()-interval '2 minutes'",
    );
    const items = await tms.lookup(awb, signal, true);
    if (items.length !== 1) throw new Fault("conflict");
    await tms.shipment(awb, signal);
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
    const cid = await initialize(s, nid, new Date(), false);
    if (!cid) throw new Fault("conflict");
    const agent = new Agent(s, provider);
    const text = await agent.complete(cid, "outreach");
    signal.throwIfAborted();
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
  const agent = new Agent(store, stop ? undefined : configured());
  const token = await agent.service.accounts.issueCustomer(cid, 180);
  try {
    signal.throwIfAborted();
    const messages = await agent.respond(cid, token, next.data.text);
    return json({ messages: messages.map((text) => ({ text })) });
  } finally {
    await agent.service.accounts.revoke({ customer: token });
  }
}
export async function evaluate(req: Request, handle?: string) {
  const cfg = getFoundation();
  if (!cfg.success || !cfg.data.ENABLE_EVAL_API ||
    ["hosted-demo", "hosted-demo-worker"].includes(process.env.RF_RUNTIME ?? ""))
    return json({ error: "disabled" }, 404);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const controller = new AbortController();
  try {
    return await Promise.race([
      processRequest(req, handle, controller.signal),
      new Promise<Response>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve(json({ error: "outcome_unverified" }, 504));
        }, cfg.data.EVAL_HTTP_MS);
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
