import { createHmac, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { tmsOrigin } from "../../src/lib/config/schema";
import type { Store } from "../../src/lib/db/store";
import { officialTransport, provisionOfficialShipment } from "../../src/lib/ops/judge-official";

vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("limits official traffic to the scoped shipment and approved actions", async () => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
  const fetchShipment = officialTransport("DLVTEST123", send);
  const target = tmsOrigin + "/v1/shipments/DLVTEST123";
  for (const path of ["/reattempt", "/opt-out"])
    await expect(fetchShipment(target + path, { method: "POST" })).resolves.toBeDefined();
  await expect(fetchShipment(target, { method: "GET" })).resolves.toBeDefined();
  for (const url of [target + "/rto", target + "/address", target + "/reattempt?x=other", tmsOrigin + "/v1/shipments/DLVOTHER1/reattempt", "https://example.invalid" + new URL(target).pathname + "/reattempt"])
    await expect(fetchShipment(url, { method: "POST" })).rejects.toThrow("auth");
  expect(send).toHaveBeenCalledTimes(3);
  expect(send.mock.calls.every(([, options]) => options?.redirect === "error")).toBe(true);
});

it("withholds an official invitation when the new NDR shares a stopped contact", async () => {
  const secret = randomUUID();
  const phone = "9" + "0".repeat(9);
  vi.stubEnv("APP_ENCRYPTION_KEY", secret);
  vi.stubEnv("JUDGE_OFFICIAL_TMS_KEY", randomUUID());
  vi.stubEnv("JUDGE_OFFICIAL_STOP_DIGESTS", createHmac("sha256", secret).update("official-stop:" + phone).digest("hex"));
  const fakeNdr = {
    awb: "DLVTEST123", ndr_id: "ndr", reason_code: "CUSTOMER_NOT_REACHABLE", customer: { phone },
  };
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(fakeNdr))
    .mockResolvedValueOnce(Response.json({ data: [fakeNdr], next_page: null }))
    .mockResolvedValueOnce(Response.json({ awb: fakeNdr.awb, opted_out: false }));
  vi.stubGlobal("fetch", send);
  const store = { pool: { query: vi.fn().mockResolvedValue({ rows: [{ hits: 1 }] }) }, digest: vi.fn() } as unknown as Store;
  await expect(provisionOfficialShipment(store, randomUUID())).resolves.toBeUndefined();
  expect(store.digest).not.toHaveBeenCalled();
  expect(send.mock.calls.filter(([, options]) => options?.method === "POST").map(([url]) => new URL(String(url)).pathname))
    .toEqual(["/v1/sandbox/ndr"]);
});
