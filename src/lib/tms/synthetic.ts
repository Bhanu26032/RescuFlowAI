// Receipt shapes shared by isolated tests, replay, and fresh workstation fixtures.
export function syntheticReceipt(url: RequestInfo | URL, init?: RequestInit) {
  const [, , , awb, action] = new URL(String(url)).pathname.split("/");
  const body = JSON.parse(String(init?.body));
  const result = { awb, status: "NDR" };
  if (action === "reattempt")
    Object.assign(result, {
      status: "REATTEMPT_SCHEDULED",
      next_attempt: { date: body.date, slot: body.slot },
    });
  else if (action === "rto") result.status = "RTO_CONFIRMED";
  else if (action === "payment-mode")
    Object.assign(result, { payment_mode: "PREPAID_PENDING", payment_link: "https://example.invalid/" });
  else if (action === "opt-out") Object.assign(result, { opted_out: true });
  else if (action === "address") Object.assign(result, { address: body });
  else throw Error("unexpected fixture");
  return Response.json(result);
}

export const workstationFixtures = [
  ["reattempt", "Parcel Studio", "CUSTOMER_NOT_REACHABLE", "en"],
  ["address", "Parcel Studio", "ADDRESS_ISSUE", "hi"],
  ["prepaid", "Parcel Studio", "COD_NOT_READY", "hinglish"],
  ["future", "River Goods", "FUTURE_DELIVERY_REQUESTED", "ta"],
  ["return", "River Goods", "CUSTOMER_REFUSED", "en"],
] as const;

export const fixtureAwb = (scenario: string) => `fixture-v1-${scenario}`;
const shipmentIds = new Set(workstationFixtures.map(([scenario]) => fixtureAwb(scenario)));

export const workstationTransport: typeof fetch = async (input, init) => {
  const path = new URL(String(input)).pathname.split("/");
  const [, , collection, reference, action] = path;
  if (collection === "pincodes" && init?.method === "GET" && /^\d{6}$/.test(reference))
    return Response.json({ pincode: reference, valid: true, serviceable: reference !== "111111" });
  if (collection === "shipments" && shipmentIds.has(reference)) {
    if (init?.method === "GET" && !action) return Response.json({ awb: reference });
    if (init?.method === "POST") return syntheticReceipt(input, init);
  }
  return new Response(null, { status: 404 });
};

export const judgeTransport: typeof fetch = async (input, init) => {
  const [, , collection, reference, action] = new URL(String(input)).pathname.split("/");
  if (collection === "pincodes" && init?.method === "GET") return workstationTransport(input, init);
  if (collection !== "shipments" || !/^judge-[a-f0-9]{32}$/.test(reference))
    return new Response(null, { status: 404 });
  if (init?.method === "GET" && !action) return Response.json({ awb: reference });
  if (init?.method === "POST" && ["reattempt", "rto", "payment-mode", "opt-out", "address"].includes(action))
    return syntheticReceipt(input, init);
  return new Response(null, { status: 404 });
};
