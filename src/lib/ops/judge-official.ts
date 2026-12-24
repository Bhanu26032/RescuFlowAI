import "server-only";
import { createHmac } from "node:crypto";
import { tmsOrigin } from "../config/schema";
import { permit } from "../customer/http";
import type { Store } from "../db/store";
import { Tms } from "../tms/client";
import { Fault } from "../tms/schemas";

export const officialReference = /^DLV[A-Z0-9]{6,24}$/;
export const officialMarker = "judge-official-";

function configuration() {
  const key = process.env.JUDGE_OFFICIAL_TMS_KEY;
  const secret = process.env.APP_ENCRYPTION_KEY;
  const stopped = process.env.JUDGE_OFFICIAL_STOP_DIGESTS?.split(",") ?? [];
  if (!key || !secret || !stopped.length || stopped.some((digest) => !/^[a-f0-9]{64}$/.test(digest)))
    throw new Fault("auth");
  return { key, secret, stopped };
}

export function officialTransport(awb: string, send: typeof fetch = fetch): typeof fetch {
  if (!officialReference.test(awb)) throw new Fault("invalid");
  const shipment = "/v1/shipments/" + awb;
  return async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method;
    if (url.origin !== tmsOrigin || url.username || url.password || url.search || url.hash ||
      !((method === "GET" && url.pathname === shipment) ||
        (method === "POST" && [shipment + "/reattempt", shipment + "/opt-out"].includes(url.pathname))))
      throw new Fault("auth");
    return send(input, { ...init, redirect: "error" });
  };
}

export function officialClient(store: Store, awb?: string) {
  const { key } = configuration();
  return new Tms(key, {
    reserve: async () => {
      await permit(store, "official-tms", 12);
      return 0;
    },
    pause: async () => {},
  }, awb ? officialTransport(awb) : undefined);
}

export async function provisionOfficialShipment(store: Store, request: string) {
  const { secret, stopped } = configuration();
  const client = officialClient(store);
  const created = await client.createSynthetic({
    reason_code: "CUSTOMER_NOT_REACHABLE", language: "en",
    customer_name: "RescueFlow Test " + request.slice(0, 12),
  }, request);
  if (!officialReference.test(created.awb)) throw new Fault("response");
  const [fresh] = await client.lookup(created.awb, undefined, true);
  const phone = fresh?.customer?.phone.slice(-10);
  if (!phone || fresh.ndr_id !== created.ndr_id || fresh.reason_code !== "CUSTOMER_NOT_REACHABLE")
    throw new Fault("response");
  const digest = createHmac("sha256", secret).update("official-stop:" + phone).digest("hex");
  const shipment = await client.shipment(created.awb);
  if (stopped.includes(digest) || shipment.opted_out === true) return;
  if (shipment.opted_out !== false) throw new Fault("response");
  return { awb: created.awb, contact: store.digest("phone:" + phone) };
}
