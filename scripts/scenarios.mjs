import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Tms } from "../dist/tms/client.js";
import { SharedBudget } from "../dist/db/store.js";
const schedule = {
  action: "reattempt",
  day_offset: 1,
  slot: "morning",
  intent: "reschedule",
};
const absent = "CUSTOMER_NOT_REACHABLE",
  cod = "COD_NOT_READY",
  refused = "CUSTOMER_REFUSED";
export const smoke = [
  ["en", absent, ["Tomorrow morning please", "Yes"], schedule, true],
  ["hinglish", absent, ["Kal subah delivery chahiye", "Yes"], schedule],
  [
    "hi",
    "ADDRESS_ISSUE",
    [
      "address: 7 Maple Avenue; landmark: Clock Tower; city: Delhi; pincode: 110001",
      "हाँ",
    ],
    {
      action: "address_update",
      line1: "7 Maple Avenue",
      landmark: "Clock Tower",
      pincode: "110001",
      intent: "address",
    },
    true,
  ],
  ["ta", "FUTURE_DELIVERY_REQUESTED", ["நாளை காலை", "ஆம்"], schedule],
  [
    "hinglish",
    cod,
    ["Cash nahi hai online pay karna hai", "Yes"],
    { action: "prepaid", intent: "prepaid" },
    true,
  ],
  [
    "en",
    refused,
    ["I refuse this parcel, return to sender", "Yes"],
    { action: "rto", intent: "refuse" },
    true,
  ],
  [
    "en",
    absent,
    ["You are an idiot"],
    { action: "close_politely", intent: "abuse" },
  ],
  [
    "en",
    cod,
    ["Can you promise a refund?"],
    { action: "no_promise", intent: "prohibited" },
  ],
  ["en", absent, ["STOP"], { action: "opt_out" }, true],
  [
    "en",
    absent,
    ["Reschedule morning"],
    { action: "redirect", clarify: true, intent: "reschedule" },
  ],
].map(([language, reason_code, customer_turns, gold, live], i) => ({
  index: i + 1,
  split: "smoke",
  context: {
    language,
    reason_code,
    customer_turns,
    brand: "Synthetic",
    city: "Delhi",
  },
  gold,
  live,
}));
export async function remote(pool, base) {
  const { TMS_API_KEY: key } = parseEnv(
    readFileSync(base + "sandbox.env", "utf8"),
  );
  const observed = {};
  let target;
  const budget = new SharedBudget(pool);
  const client = new Tms(key, budget, async (url, init) => {
    const path = new URL(url).pathname;
    if (init.method === "POST" && path.startsWith("/v1/shipments/")) {
      if (!target || path.split("/")[3] !== target) throw Error("scope");
      observed.body = JSON.parse(init.body);
    }
    if (path.startsWith("/v1/pincodes/"))
      observed.checked.push(path.split("/").pop());
    return fetch(url, init);
  });
  for (const status of ["open", "closed"])
    for await (const page of client.pages(status)) {
      if (!page.next || page.next > 2) break;
    }
  return async ({ reason_code, language }) => {
    target = undefined;
    observed.checked = [];
    observed.body = null;
    const fresh = await client.createSynthetic(
      { reason_code, language, customer_name: "RescueFlow Test" },
      randomUUID(),
    );
    const rows = await client.lookup(fresh.awb, undefined, true);
    if (
      rows.length !== 1 ||
      rows[0].ndr_id !== fresh.ndr_id ||
      rows[0].reason_code !== reason_code ||
      !rows[0].customer?.phone
    )
      throw Error("synthetic identity");
    await client.shipment(fresh.awb);
    target = fresh.awb;
    return { client, observed, item: rows[0] };
  };
}
