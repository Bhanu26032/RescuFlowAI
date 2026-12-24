import { syntheticReceipt } from "../../scripts/synthetic-receipt.mjs";
import { vi, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Tms, retryAfter } from "../../src/lib/tms/client";
import { type Action, validate } from "../../src/lib/tms/schemas";
vi.mock("server-only", () => ({}));
const now = Date.parse("2026-01-05T00:00:00Z");
function setup(fn: typeof fetch, timeout = 8000) {
  let time = now;
  const sleep = vi.fn(async (ms: number) => {
    time += ms;
  });
  const budget = {
    reserve: vi.fn(async () => 0),
    pause: vi.fn(async () => {}),
  };
  const client = new Tms(
    "fixture-only",
    budget,
    fn,
    { sleep, now: () => time, random: () => 0.5 },
    timeout,
  );
  return { client, sleep, budget };
}
const ok = () => Response.json({ awb: "A" });
it("provisions only with an explicit bootstrap key and keeps sandbox calls scoped", async () => {
  const call = vi.fn<typeof fetch>(async (url) =>
    String(url).endsWith("/tenants")
      ? Response.json({ tenant_id: "test", api_key: "fixture" })
      : String(url).endsWith("/webhooks")
        ? Response.json({ success: true })
        : Response.json(row(1)),
  );
  const { budget, client } = setup(call);
  await Tms.createTenant(budget, randomUUID(), undefined, call);
  expect(new Headers(call.mock.calls[0][1]?.headers).has("Authorization")).toBe(
    false,
  );
  await client.createSynthetic(
    { customer_name: "Fixture", language: "ta", reason_code: "COD_NOT_READY" },
    randomUUID(),
  );
  vi.stubEnv("APP_BASE_URL", "https://example.invalid");
  try {
    await client.registerWebhook(randomUUID());
  } finally {
    vi.unstubAllEnvs();
  }
  expect(call.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual(
    ["/v1/sandbox/tenants", "/v1/sandbox/ndr", "/v1/webhooks"],
  );
});
it("does not claim an asynchronous acknowledgement is final", async () => {
  const { client } = setup(async () =>
    Response.json({ success: true }, { status: 202 }),
  );
  await expect(
    client.dispatch(
      "A",
      { kind: "opt-out", body: {} },
      randomUUID(),
      async () => {},
    ),
  ).rejects.toThrow("response");
});
const hook = async () => {};
it("isolates bearer headers and budgets across concurrent clients", async () => {
  const budget = {
    reserve: vi.fn(async () => 0),
    pause: vi.fn(async () => {}),
  };
  const clients = [randomUUID(), randomUUID()].map((key) => {
    const transport = vi.fn<typeof fetch>(async () => ok());
    const client = new Tms(key, budget, transport);
    return { client, transport, key };
  });
  await Promise.all(clients.map(({ client }) => client.shipment("A")));
  for (const { client, transport, key } of clients) {
    const header = new Headers(transport.mock.calls[0][1]?.headers);
    expect(header.get("Authorization") === "Bearer " + key).toBe(true);
    expect(client.hash === key).toBe(false);
    expect(budget.reserve).toHaveBeenCalledWith(client.hash);
  }
  expect(clients[0].client.hash).not.toBe(clients[1].client.hash);
});
it("bounds network failures and discards transport error details", async () => {
  const { client, budget } = setup(async () => {
    throw Error("fixture-only");
  });
  await expect(client.shipment("A")).rejects.toThrow(/^network$/);
  expect(budget.reserve).toHaveBeenCalledTimes(4);
});
it("keeps the exact POST and idempotency key across 5xx and 429", async () => {
  const statuses = [507, 429, 400];
  const call = vi.fn<typeof fetch>(
    async () =>
      new Response(null, {
        status: statuses.shift(),
        headers: { "Retry-After": "2" },
      }),
  );
  const { client, budget, sleep } = setup(call);
  const key = randomUUID();
  const body = { date: "2026-01-06", slot: "evening", note: "" } as const;
  await expect(
    client.dispatch("A", { kind: "reattempt", body }, key, hook),
  ).rejects.toThrow("rejected");
  expect(budget.reserve).toHaveBeenCalledTimes(3);
  expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([375, 2000]);
  for (const [url, init] of call.mock.calls) {
    expect(new URL(String(url)).pathname).toBe("/v1/shipments/A/reattempt");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify(body));
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
  }
});
it("keeps AWB lookup separate from paginated open and closed requests", async () => {
  const call = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 400 }),
  );
  const { client } = setup(call);
  await expect(client.pages("open").next()).rejects.toThrow("rejected");
  await expect(client.pages("closed").next()).rejects.toThrow("rejected");
  await expect(client.lookup("A")).rejects.toThrow("rejected");
  expect(
    call.mock.calls.map(([url, init]) => {
      const { pathname, search } = new URL(String(url));
      return init?.method + " " + pathname + search;
    }),
  ).toEqual([
    "GET /v1/ndr?status=open&page=1&per_page=50",
    "GET /v1/ndr?status=closed&page=1&per_page=50",
    "GET /v1/ndr?awb=A",
  ]);
});
it("restricts origin and sends server bearer header", async () => {
  const call = vi.fn<typeof fetch>(async () => ok());
  const { client } = setup(call);
  await client.shipment("A");
  expect(call.mock.calls[0][0]).toBe(
    "https://d2fx6o52qv8n2b.cloudfront.net/v1/shipments/A",
  );
  expect(new Headers(call.mock.calls[0][1]?.headers).get("Authorization")).toBe(
    "Bearer fixture-only",
  );
  await expect(client.shipment("../else")).rejects.toThrow("invalid");
  expect(call).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(client)).not.toContain("fixture-only");
});
it.each([400, 401, 403, 404, 422])("does not retry HTTP %i", async (status) => {
  const { client, budget } = setup(
    async () => new Response("private-body", { status }),
  );
  await expect(client.shipment("A")).rejects.toThrow(/^(auth|rejected)$/);
  expect(budget.reserve).toHaveBeenCalledTimes(1);
});
it.each([500, 501, 502, 503, 504, 507, 599])(
  "bounds HTTP %i retries with exponential jitter",
  async (status) => {
    const { client, sleep, budget } = setup(
      async () => new Response(null, { status }),
    );
    await expect(client.shipment("A")).rejects.toThrow("transient");
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([375, 750, 1500]);
    expect(budget.reserve).toHaveBeenCalledTimes(4);
  },
);
it("parses both Retry-After formats and pauses the credential", async () => {
  expect(retryAfter("2", now)).toBe(2000);
  expect(retryAfter(new Date(now + 4000).toUTCString(), now)).toBe(4000);
  const { client, budget } = setup(
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  await expect(client.shipment("A")).rejects.toThrow("deadline");
  expect(budget.pause).toHaveBeenCalledWith(client.hash, 60000);
});
it("aborts timed out requests", async () => {
  const { client } = setup(
    (_, init) =>
      new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(Error("hidden"))),
      ),
    5,
  );
  await expect(client.shipment("A")).rejects.toThrow("timeout");
});
it("respects cancellation before sending", async () => {
  const { client, budget } = setup(async () => ok());
  await expect(client.shipment("A", AbortSignal.abort())).rejects.toThrow(
    "cancelled",
  );
  expect(budget.reserve).not.toHaveBeenCalled();
});
it("rejects unsupported response envelopes without disclosing content", async () => {
  const { client } = setup(async () => Response.json({ private: "sensitive" }));
  await expect(client.shipment("A")).rejects.toThrow(/^response$/);
});
const row = (n: number) => ({
  awb: "a" + n,
  ndr_id: "n" + n,
  reason_code: "COD_NOT_READY",
});
it("iterates 2000 synthetic records using 40 paged requests", async () => {
  const { client, budget } = setup(async (url) => {
    const query = new URL(String(url)).searchParams;
    const n = Number(query.get("page"));
    return Response.json({
      data: Array.from({ length: 50 }, (_, i) => row(50 * (n - 1) + i)),
      next_page: n === 40 ? null : n + 1,
    });
  });
  let total = 0;
  for await (const page of client.pages("open")) total += page.items.length;
  expect(total).toBe(2000);
  expect(budget.reserve).toHaveBeenCalledTimes(40);
});
it("deduplicates across nonconsecutive closed pages", async () => {
  const { client } = setup(async (url) =>
    Response.json({
      data: [row(1)],
      next_page: String(url).includes("page=1&") ? 3 : null,
    }),
  );
  const counts = [];
  for await (const page of client.pages("closed"))
    counts.push(page.items.length);
  expect(counts).toEqual([1, 0]);
});
it("rejects nonadvancing pagination", async () => {
  const { client } = setup(async () =>
    Response.json({ data: [], next_page: 1 }),
  );
  await expect(client.pages("open").next()).rejects.toThrow("response");
});
const address = {
  kind: "address",
  body: { line1: "12 Test", landmark: "Test", city: "Test", pincode: "110001" },
} as const;
it.each(["000000", "12", "12345x"])("rejects malformed pin %s", (pincode) => {
  expect(() =>
    validate({ ...address, body: { ...address.body, pincode } }, now),
  ).toThrow("invalid");
});
it("requires house number, explicit RTO reason and valid IST day", () => {
  expect(() =>
    validate(
      { ...address, body: { ...address.body, line1: "Test Street" } },
      now,
    ),
  ).toThrow("invalid");
  expect(() => validate({ kind: "rto", body: { reason: " " } }, now)).toThrow(
    "invalid",
  );
  expect(() =>
    validate(
      {
        kind: "reattempt",
        body: { date: "2026-01-11", slot: "morning", note: "" },
      },
      now,
    ),
  ).toThrow("invalid");
});
it("fails closed when serviceability is unavailable", async () => {
  const call = vi.fn<typeof fetch>(async () => {
    throw Error("sensitive");
  });
  await expect(
    setup(call).client.dispatch("A", address, randomUUID(), hook),
  ).rejects.toThrow(/^network$/);
  expect(
    call.mock.calls.every(([url]) => String(url).includes("pincodes/")),
  ).toBe(true);
});
it("uses exact official bodies and stable idempotency headers for all five actions", async () => {
  const call = vi.fn<typeof fetch>(async (url, init) =>
    String(url).includes("pincodes")
      ? Response.json({
          pincode: String(url).split("/").pop(),
          valid: true,
          serviceable: true,
        })
      : syntheticReceipt(url,init),
  );
  const { client } = setup(call);
  const actions: Action[] = [
    address,
    { kind: "opt-out", body: {} },
    { kind: "payment-mode", body: { mode: "prepaid" } },
    { kind: "rto", body: { reason: "declined" } },
    {
      kind: "reattempt",
      body: { date: "2026-01-05", slot: "morning", note: "" },
    },
  ];
  for (const action of actions) {
    const key = randomUUID();
    await client.dispatch("A", action, key, hook);
    const [path, init] = call.mock.calls.at(-1)!;
    expect(String(path).endsWith("/shipments/A/" + action.kind)).toBe(true);
    expect(JSON.parse(String(init?.body))).toEqual(action.body);
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
  }
});
it("pins the published origin and rejects lookalike or insecure hosts", async () => {
  const { features, tmsOrigin } = await import("../../src/lib/config/schema");
  const valid = (url: string) =>
    features.tms.safeParse({ TMS_BASE_URL: url, TMS_API_KEY: "fixture" })
      .success;
  expect(valid(tmsOrigin)).toBe(true);
  expect(valid(tmsOrigin + ".example.invalid")).toBe(false);
  expect(valid(tmsOrigin.replace("https:", "http:"))).toBe(false);
});
it("validates sandbox page metadata and strips unused personal fields", async () => {
  const packet = {
    page: 1,
    per_page: 1,
    total: 1,
    next_page: null,
    data: [{ ...row(1), address: { city: "fixture" }, courier_remark: "omit" }],
  };
  const { client } = setup(async () => Response.json(packet));
  expect(await client.lookup("a1")).toEqual([row(1)]);
  expect((await client.pages("open", 1).next()).value).toEqual({
    items: [row(1)],
    next: null,
  });
  for (const change of [
    { page: 2 },
    { per_page: 2 },
    { total: 0 },
    { data: undefined, items: [row(1)] },
  ])
    await expect(
      setup(async () => Response.json({ ...packet, ...change }))
        .client.pages("open", 1)
        .next(),
    ).rejects.toThrow("response");
});
it("keeps ordinary shipment history separate from correlated write proof", async () => {
  const at = "2026-01-05T04:30:00Z";
  const history = { at, event: "attempt", detail: "omit" };
  const client = setup(async () =>
    Response.json({ awb: "A", status: "open", timeline: [history] }),
  ).client;
  expect(await client.shipment("A")).toEqual({
    awb: "A",
    status: "open",
    timeline: [{ at, event: "attempt" }],
  });
  const malformed = setup(async () =>
    Response.json({
      awb: "A",
      timeline: [{ ...history, idempotency_key: "untrusted" }],
    }),
  ).client;
  await expect(malformed.shipment("A")).rejects.toThrow("response");
});
it("checks the pincode echo and never accepts an invalid location as serviceable", async () => {
  const client = setup(async () =>
    Response.json({ pincode: "110001", valid: false, serviceable: true }),
  ).client;
  expect((await client.serviceability("110001")).serviceable).toBe(false);
  await expect(client.serviceability("110002")).rejects.toThrow("response");
});
it("treats a scoped prepaid-pending receipt as mode acceptance and discards any link", async () => {
  const { shipmentReceipt } = await import("../../src/lib/tms/schemas");
  const schema = shipmentReceipt("sandbox-test-awb", { kind: "payment-mode", body: { mode: "prepaid" } });
  const response = { awb: "sandbox-test-awb", status: "OPEN", payment_mode: "PREPAID_PENDING" };
  expect(schema.parse(response)).toEqual({ success: true });
  expect(schema.parse({ ...response, payment_link: "https://example.invalid/private" }))
    .toEqual({ success: true });
  expect(schema.safeParse({ ...response, payment_mode: "PAID" }).success).toBe(false);
});
