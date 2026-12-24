import { createHmac, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { tmsOrigin } from "../../src/lib/config/schema";
import type { Store } from "../../src/lib/db/store";
import { officialTransport, provisionOfficialShipment, verifyApprovedPilot } from "../../src/lib/ops/judge-official";

vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("limits official traffic to the scoped shipment and approved actions", async () => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
  const fetchShipment = officialTransport("DLVTEST123", ["reattempt"], send);
  const target = tmsOrigin + "/v1/shipments/DLVTEST123";
  for (const path of ["/reattempt", "/opt-out"])
    await expect(fetchShipment(target + path, { method: "POST" })).resolves.toBeDefined();
  await expect(fetchShipment(target, { method: "GET" })).resolves.toBeDefined();
  for (const url of [target + "/rto", target + "/address", target + "/reattempt?x=other", tmsOrigin + "/v1/shipments/DLVOTHER1/reattempt", "https://example.invalid" + new URL(target).pathname + "/reattempt"])
    await expect(fetchShipment(url, { method: "POST" })).rejects.toThrow("auth");
  expect(send).toHaveBeenCalledTimes(3);
  expect(send.mock.calls.every(([, options]) => options?.redirect === "error")).toBe(true);
});

it("withholds an official invitation when the shipment shares a stopped contact", async () => {
  const secret = randomUUID();
  const phone = "9" + "0".repeat(9);
  vi.stubEnv("APP_ENCRYPTION_KEY", secret);
  vi.stubEnv("JUDGE_OFFICIAL_TMS_KEY", randomUUID());
  vi.stubEnv("JUDGE_OFFICIAL_STOP_DIGESTS", createHmac("sha256", secret).update("official-stop:" + phone).digest("hex"));
  const fakeNdr = {
    awb: "DLVTEST123", ndr_id: "ndr", reason_code: "CUSTOMER_NOT_REACHABLE", customer: { phone },
    attempted_at: new Date(Date.now() - 1000).toISOString(),
  };
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [fakeNdr], next_page: null }))
    .mockResolvedValueOnce(Response.json({ awb: fakeNdr.awb, opted_out: false }));
  vi.stubGlobal("fetch", send);
  const store = { pool: { query: vi.fn().mockResolvedValue({ rows: [{ hits: 1 }] }) }, digest: vi.fn() } as unknown as Store;
  await expect(provisionOfficialShipment(store, { reason: "CUSTOMER_NOT_REACHABLE", awb: fakeNdr.awb })).resolves.toBeUndefined();
  expect(store.digest).not.toHaveBeenCalled();
  expect(send.mock.calls.filter(([, options]) => options?.method === "POST").map(([url]) => new URL(String(url)).pathname))
    .toEqual([]);
});

it("uses the organizer-provided fresh shipment and its permitted serviceability and action routes", async () => {
  const fakeNdr = {
    awb: "DLVTEST123", ndr_id: "ndr", reason_code: "ADDRESS_ISSUE", brand: "Plum",
    attempted_at: new Date(Date.now() - 1000).toISOString(), customer: { phone: "9" + "0".repeat(9), preferred_language: "hi" },
  };
  vi.stubEnv("APP_ENCRYPTION_KEY", randomUUID());
  vi.stubEnv("JUDGE_OFFICIAL_TMS_KEY", randomUUID());
  vi.stubEnv("JUDGE_OFFICIAL_STOP_DIGESTS", "a".repeat(64));
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [fakeNdr], next_page: null }))
    .mockResolvedValueOnce(Response.json({ awb: fakeNdr.awb, opted_out: false }));
  vi.stubGlobal("fetch", send);
  const store = { pool: { query: vi.fn().mockResolvedValue({ rows: [{ hits: 1 }] }) }, digest: vi.fn(() => "digest") } as unknown as Store;
  await expect(provisionOfficialShipment(store, {
    awb: fakeNdr.awb, reason: "ADDRESS_ISSUE",
  })).resolves.toEqual({ awb: fakeNdr.awb, brand: "Plum", contact: "digest", preferred: "hi" });
  expect(send.mock.calls.every(([, options]) => options?.method === "GET")).toBe(true);

  const transport = officialTransport(fakeNdr.awb, ["address"], send.mockResolvedValue(new Response()));
  await expect(transport(tmsOrigin + "/v1/pincodes/110001", { method: "GET" })).resolves.toBeDefined();
  await expect(transport(tmsOrigin + "/v1/shipments/" + fakeNdr.awb + "/address", { method: "POST" })).resolves.toBeDefined();
  await expect(transport(tmsOrigin + "/v1/shipments/" + fakeNdr.awb + "/reattempt", { method: "POST" })).rejects.toThrow("auth");
});

it("requires an expiring record and AWB match before looking up an approved pilot shipment", async () => {
  const record = randomUUID();
  const awb = "DLVTEST123";
  vi.stubEnv("JUDGE_OFFICIAL_PILOT", record + ":" + awb);
  vi.stubEnv("JUDGE_OFFICIAL_PILOT_UNTIL", new Date(Date.now() - 1000).toISOString());
  const store = {} as Store;
  const send = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", send);
  await expect(verifyApprovedPilot(store, record, { awb, reason: "CUSTOMER_NOT_REACHABLE" })).rejects.toThrow("auth");
  vi.stubEnv("JUDGE_OFFICIAL_PILOT_UNTIL", new Date(Date.now() + 60000).toISOString());
  await expect(verifyApprovedPilot(store, record, { awb: "DLVOTHER123", reason: "CUSTOMER_NOT_REACHABLE" })).rejects.toThrow("auth");
  expect(send).not.toHaveBeenCalled();
});
