// Used only in the offline demo, replay and isolated tests.
export function syntheticReceipt(url, init) {
  const [, , , awb, action] = new URL(String(url)).pathname.split("/");
  const body = JSON.parse(String(init.body));
  const result = { awb, status: "NDR" };
  if (action === "reattempt")
    Object.assign(result, {
      status: "REATTEMPT_SCHEDULED",
      next_attempt: { date: body.date, slot: body.slot },
    });
  else if (action === "rto") result.status = "RTO_CONFIRMED";
  else if (action === "payment-mode")
    Object.assign(result, {
      payment_mode: "PREPAID_PENDING",
      payment_link: "https://example.invalid/",
    });
  else if (action === "opt-out") Object.assign(result, { opted_out: true });
  else if (action === "address") Object.assign(result, { address: body });
  else throw Error("unexpected fixture");
  return Response.json(result);
}
