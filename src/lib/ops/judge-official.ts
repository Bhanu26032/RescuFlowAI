import "server-only";
import { createHmac } from "node:crypto";
import { tmsOrigin } from "../config/schema";
import { permit } from "../customer/http";
import type { Store } from "../db/store";
import { Tms } from "../tms/client";
import { Fault, pin, type Action, type reason } from "../tms/schemas";
import type { z } from "zod";

export const officialReference = /^DLV[A-Z0-9]{6,24}$/;
export const officialMarker = "judge-official-";

export function approvedPilot(record: string, awb: string) {
  return process.env.JUDGE_OFFICIAL_PILOT === record + ":" + awb &&
    officialReference.test(awb) && Date.parse(process.env.JUDGE_OFFICIAL_PILOT_UNTIL ?? "") > Date.now();
}

function configuration() {
  const key = process.env.JUDGE_OFFICIAL_TMS_KEY;
  const secret = process.env.APP_ENCRYPTION_KEY;
  const stopped = process.env.JUDGE_OFFICIAL_STOP_DIGESTS?.split(",") ?? [];
  if (!key || !secret || !stopped.length || stopped.some((digest) => !/^[a-f0-9]{64}$/.test(digest)))
    throw new Fault("auth");
  return { key, secret, stopped };
}

export function archivedOfficialStop(key: string, phone: string | undefined) {
  if (key !== process.env.JUDGE_OFFICIAL_TMS_KEY || !phone) return false;
  const { secret, stopped } = configuration();
  return stopped.includes(createHmac("sha256", secret).update("official-stop:" + phone.slice(-10)).digest("hex"));
}

type OfficialAction = Exclude<Action["kind"], "opt-out">;
type Scenario = { reason: z.infer<typeof reason>; awb: string };

export function officialTransport(awb: string, actions: readonly OfficialAction[], send: typeof fetch = fetch): typeof fetch {
  if (!officialReference.test(awb)) throw new Fault("invalid");
  const shipment = "/v1/shipments/" + awb;
  const writes = new Set([...actions, "opt-out"].map((action) => shipment + "/" + action));
  return async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method;
    const serviceability = actions.includes("address") && url.pathname.startsWith("/v1/pincodes/") &&
      pin.safeParse(url.pathname.slice("/v1/pincodes/".length)).success;
    if (url.origin !== tmsOrigin || url.username || url.password || url.search || url.hash ||
      !((method === "GET" && (url.pathname === shipment || serviceability)) ||
        (method === "POST" && writes.has(url.pathname))))
      throw new Fault("auth");
    return send(input, { ...init, redirect: "error" });
  };
}

export function officialClient(store: Store, scope?: { awb: string; actions: OfficialAction[] }) {
  const { key } = configuration();
  return new Tms(key, {
    reserve: async () => {
      await permit(store, "official-tms", 12);
      return 0;
    },
    pause: async () => {},
  }, scope ? officialTransport(scope.awb, scope.actions) : undefined);
}

export async function verifyApprovedPilot(store: Store, record: string, { awb, reason }: Scenario) {
  if (!approvedPilot(record, awb)) throw new Fault("auth");
  const { secret, stopped } = configuration();
  const client = officialClient(store);
  const rows = await client.lookup(awb, undefined, true);
  const [item] = rows;
  const phone = item?.customer?.phone.slice(-10);
  if (rows.length !== 1 || !phone || !item.brand || item.reason_code !== reason)
    throw new Fault("response");
  const digest = createHmac("sha256", secret).update("official-stop:" + phone).digest("hex");
  const shipment = await client.shipment(awb);
  if (stopped.includes(digest) || shipment.opted_out === true) return;
  if (shipment.opted_out !== false || shipment.status !== "NDR" || !shipment.timeline?.length ||
    shipment.timeline.some((event) => !("event" in event) || event.event !== "DELIVERY_FAILED"))
    throw new Fault("response");
  return { awb, brand: item.brand, contact: store.digest("phone:" + phone),
    preferred: item.customer?.preferred_language };
}

export async function provisionOfficialShipment(store: Store, { awb, reason }: Scenario) {
  const { secret, stopped } = configuration();
  const client = officialClient(store);
  if (!officialReference.test(awb)) throw new Fault("invalid");
  const rows = await client.lookup(awb, undefined, true);
  const [fresh] = rows;
  const phone = fresh?.customer?.phone.slice(-10);
  if (rows.length !== 1 || !phone || fresh.reason_code !== reason)
    throw new Fault("response");
  const age = Date.now() - Date.parse(fresh.attempted_at ?? "");
  if (!(age >= 0 && age < 86400000)) throw new Fault("invalid");
  const digest = createHmac("sha256", secret).update("official-stop:" + phone).digest("hex");
  const shipment = await client.shipment(awb);
  if (stopped.includes(digest) || shipment.opted_out === true) return;
  if (shipment.opted_out !== false) throw new Fault("response");
  if (!fresh.brand) throw new Fault("invalid");
  return { awb, brand: fresh.brand, contact: store.digest("phone:" + phone),
    preferred: fresh.customer?.preferred_language };
}
