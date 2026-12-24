import { syntheticReceipt } from "../../scripts/synthetic-receipt.mjs";
import { it, expect, vi, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { pool, restartFixture, testPool } from "./support";
import { Store, SharedBudget, transaction } from "../../src/lib/db/store";
import { Executor } from "../../src/lib/tms/actions";
import { Tms } from "../../src/lib/tms/client";
import type { Action } from "../../src/lib/tms/schemas";
vi.mock("server-only", () => ({}));
beforeAll(async () => {
  await pool.query(readFileSync("supabase/migrations/001_tms.sql", "utf8"));
});
afterAll(() => pool.end());
const action: Action = {
  kind: "reattempt",
  body: { date: "2026-01-05", slot: "morning", note: "synthetic-note" },
};
const item = {
  awb: "test-awb",
  ndr_id: "event-1",
  reason_code: "ADDRESS_ISSUE" as const,
  customer: { phone: "9000000000" },
};
const secret = randomUUID();
it("persists 2000 synthetic NDRs over 40 pages with ordered timelines", async () => {
  let calls = 0;
  const client = new Tms(
    randomUUID(),
    { reserve: async () => 0, pause: async () => {} },
    async (url) => {
      const n = Number(new URL(String(url)).searchParams.get("page"));
      calls++;
      const items = Array.from({ length: 50 }, (_, i) => {
        const seq = (n - 1) * 50 + i;
        return {
          awb: "bulk-" + seq,
          ndr_id: "n-" + seq,
          reason_code: "COD_NOT_READY",
        };
      });
      return Response.json({ data: items, next_page: n === 40 ? null : n + 1 });
    },
  );
  const store = await Store.bind(pool, client, secret);
  expect(await store.poll("open")).toBe(true);
  expect(await store.poll("open")).toBe(false);
  expect(calls).toBe(40);
  const summary = await pool.query(
    `SELECT count(distinct n.external_id)::int AS ndrs,
    count(distinct n.shipment_id)::int AS shipments,count(e.id)::int AS events
    FROM rescue.ndrs n JOIN rescue.shipment_events e USING(tenant_id,shipment_id)
    WHERE n.tenant_id=$1`,
    [store.tenant],
  );
  expect(summary.rows[0]).toEqual({
    ndrs: 2000,
    shipments: 2000,
    events: 4000,
  });
}, 60000);
it("checks migrated indexes and rejects cross-tenant shipment references", async () => {
  const tables = await pool.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='rescue' ORDER BY tablename",
  );
  expect(tables.rows.map((x) => x.tablename)).toEqual([
    "action_ledger",
    "ndrs",
    "opt_outs",
    "rate_limits",
    "shipment_events",
    "shipments",
    "sync_checkpoints",
    "tenants",
  ]);
  const indexes = await pool.query(
    "SELECT indexdef FROM pg_indexes WHERE schemaname='rescue'",
  );
  const definitions = indexes.rows.map((x) => x.indexdef).join("\n");
  for (const fields of [
    "(tenant_id, awb)",
    "(tenant_id, external_id)",
    "(tenant_id, confirmation)",
    "(idem)",
    "(tenant_id, shipment_id, at, id)",
    "one_active_change",
  ])
    expect(definitions).toContain(fields);
  const a = await fixture(),
    b = await fixture();
  await expect(
    pool.query(
      `INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,reason,status)
    SELECT $1,id,'cross','COD_NOT_READY','open' FROM rescue.shipments WHERE tenant_id=$2`,
      [a.store.tenant, b.store.tenant],
    ),
  ).rejects.toMatchObject({ code: "23503" });
});
it("prepares one uncertain booking for process restart", async () => {
  await pool.query(
    "CREATE TABLE public.fixture_bookings(idem uuid PRIMARY KEY,digest text NOT NULL,calls int NOT NULL)",
  );
  const store = await restartFixture(true);
  await store.poll("open");
  expect(
    await new Executor(store).submit("restart", randomUUID(), action),
  ).toBe("UNCERTAIN");
  expect(
    (await pool.query("SELECT calls FROM public.fixture_bookings")).rows,
  ).toEqual([{ calls: 4 }]);
});
async function fixture() {
  const key = randomUUID();
  const remote = new Map<string, string>();
  const calls: string[] = [];
  const mode = {
    lose: 0,
    fail: 0,
    proof: false,
    service: true,
    conflict: false,
  };
  const transport: typeof fetch = async (url, init) => {
    if (String(url).includes("/ndr"))
      return Response.json({ data: [item, item], next_page: null });
    if (String(url).includes("/pincodes"))
      return Response.json({
        pincode: String(url).split("/").pop(),
        valid: true,
        serviceable: mode.service,
      });
    if (init?.method === "POST") {
      const idem = new Headers(init.headers).get("Idempotency-Key")!;
      calls.push(idem);
      if (mode.conflict) return new Response(null, { status: 409 });
      if (mode.fail-- > 0) return new Response(null, { status: 503 });
      if (remote.has(idem) && remote.get(idem) !== init.body)
        throw Error("changed");
      remote.set(idem, String(init.body));
      if (mode.lose-- > 0) throw Error("simulated loss");
      return syntheticReceipt(url,init);
    }
    return Response.json({
      awb: item.awb,
      timeline: [
        {
          action: "reattempt",
          success: true,
          idempotency_key: mode.proof ? calls[0] : randomUUID(),
        },
      ],
    });
  };
  const connect = () =>
    Store.bind(
      pool,
      new Tms(
        key,
        { reserve: async () => 0, pause: async () => {} },
        transport,
        {
          now: () => Date.parse("2026-01-05T05:00Z"),
          random: () => 0,
          sleep: async () => {},
        },
      ),
      secret,
    );
  const store = await connect();
  const polls = await Promise.all([store.poll("open"), store.poll("open")]);
  expect(polls.sort()).toEqual([false, true]);
  const executor = new Executor(store);
  const confirmation = randomUUID();
  const send = (input = action) =>
    executor.submit(item.awb, confirmation, input);
  return { store, executor, remote, calls, mode, send, confirmation, connect };
}
it("uses a real server, rolls back failed transactions", async () => {
  const hash = randomUUID();
  await expect(
    transaction(pool, async (db) => {
      await db.query("INSERT INTO rescue.tenants(credential_hash) VALUES($1)", [
        hash,
      ]);
      throw Error("abort");
    }),
  ).rejects.toThrow("storage");
  expect(
    (
      await pool.query(
        "SELECT id FROM rescue.tenants WHERE credential_hash=$1",
        [hash],
      )
    ).rowCount,
  ).toBe(0);
});
it("coordinates independent workers and credential pauses in SQL", async ({
  onTestFinished,
}) => {
  const second = testPool();
  onTestFinished(() => second.end());
  const a = new SharedBudget(pool),
    b = new SharedBudget(second);
  const hash = randomUUID();
  const waits = await Promise.all([
    a.reserve(hash),
    b.reserve(hash),
    a.reserve(hash),
  ]);
  expect(waits.filter((x) => x === 0)).toHaveLength(1);
  await a.pause(hash, 60000);
  expect(await b.reserve(hash)).toBeGreaterThan(50000);
  expect(await b.reserve(randomUUID())).toBe(0);
});
it("deduplicates overlapping polling and trusted webhook hints across tenant boundaries", async () => {
  const a = await fixture(),
    b = await fixture();
  await a.store.webhook({
    type: "ndr.created",
    awb: item.awb,
    ndr_id: item.ndr_id,
  });
  await expect(
    a.store.webhook({ type: "ndr.created", awb: item.awb, ndr_id: "missing" }),
  ).rejects.toThrow("response");
  expect(await a.send()).toBe("SUCCEEDED");
  const events = await a.store.timeline(item.awb);
  expect(events.map((x) => x.kind)).toEqual([
    "ndr_discovered",
    "ndr_synced",
    "action_requested",
    "execution_started",
    "attempt",
    "action_succeeded",
  ]);
  expect(await b.store.timeline(item.awb)).toHaveLength(2);
  expect(JSON.stringify(events)).not.toContain("synthetic-note");
  expect(JSON.stringify(events)).not.toContain(item.customer.phone);
});
it("serializes duplicate confirmations and allows a later confirmation", async () => {
  const f = await fixture();
  await Promise.all([f.send(), f.send(), f.send()]);
  expect(f.calls).toHaveLength(1);
  expect(await f.send()).toBe("SUCCEEDED");
  await expect(
    f.send({ kind: "rto", body: { reason: "denied" } }),
  ).rejects.toThrow("conflict");
  await f.executor.submit(item.awb, randomUUID(), action);
  expect(f.remote.size).toBe(2);
});
it("recovers a transient failure before mutation", async () => {
  const f = await fixture();
  f.mode.fail = 1;
  expect(await f.send()).toBe("SUCCEEDED");
  expect(f.calls).toHaveLength(2);
  expect(f.remote.size).toBe(1);
});
it("holds a conflicting write for reconciliation without automatic retry", async () => {
  const f = await fixture();
  f.mode.conflict = true;
  expect(await f.send()).toBe("UNCERTAIN");
  expect(await f.send()).toBe("UNCERTAIN");
  expect(f.calls).toHaveLength(1);
  expect(f.remote.size).toBe(0);
  await expect(
    f.executor.submit(item.awb, randomUUID(), action),
  ).rejects.toThrow("conflict");
});
it("protects addresses and rejects ciphertext under another tenant or confirmation", async () => {
  const f = await fixture(),
    other = await fixture();
  const body = {
    line1: "12 Synthetic Marker",
    landmark: "Test Gate",
    city: "Fixture",
    pincode: "110001",
  };
  expect(await f.send({ kind: "address", body })).toBe("SUCCEEDED");
  const result = await pool.query(
    `SELECT a.payload,s.contact,t.credential_hash
    FROM rescue.action_ledger a JOIN rescue.shipments s ON a.shipment_id=s.id
    JOIN rescue.tenants t ON t.id=a.tenant_id WHERE a.confirmation=$1`,
    [f.confirmation],
  );
  const { payload, contact, credential_hash } = result.rows[0];
  expect(payload.includes(body.line1)).toBe(false);
  expect(contact).toMatch(/^[a-f0-9]{64}$/);
  expect(credential_hash).toBe(f.store.tms.hash);
  expect(JSON.stringify(await f.store.timeline(item.awb))).not.toContain(
    body.line1,
  );
  expect(() => other.store.recover(payload, f.confirmation)).toThrow("storage");
  expect(() => f.store.recover(payload, randomUUID())).toThrow("storage");
});
it("retries a lost response using one persisted key", async () => {
  const f = await fixture();
  f.mode.lose = 1;
  expect(await f.send()).toBe("SUCCEEDED");
  expect(f.calls).toHaveLength(2);
  expect(f.remote.size).toBe(1);
  const row = (
    await pool.query(
      "SELECT payload,attempts,idem FROM rescue.action_ledger WHERE confirmation=$1",
      [f.confirmation],
    )
  ).rows[0];
  expect(row.payload.includes("synthetic-note")).toBe(false);
  expect(row.attempts).toBe(2);
  expect(row.idem).toBe(f.calls[0]);
});
it("reconciles repeated loss only with attributable proof", async () => {
  const f = await fixture();
  f.mode.lose = 4;
  f.mode.proof = true;
  expect(await f.send()).toBe("SUCCEEDED");
  expect(f.calls).toHaveLength(4);
  expect(f.remote.size).toBe(1);
  expect((await f.store.timeline(item.awb)).map((x) => x.kind)).toContain(
    "reconciliation_completed",
  );
});
it("escalates inconclusive evidence and blocks conflicting work", async () => {
  const f = await fixture();
  f.mode.lose = 4;
  expect(await f.send()).toBe("UNCERTAIN");
  expect(f.remote.size).toBe(1);
  await expect(
    f.executor.submit(item.awb, randomUUID(), action),
  ).rejects.toThrow("conflict");
  expect(await f.executor.pending()).toHaveLength(1);
  expect(await f.send()).toBe("UNCERTAIN");
  expect(f.calls).toHaveLength(4);
  f.mode.proof = true;
  expect(await f.executor.resume(f.confirmation)).toBe("SUCCEEDED");
  expect(f.calls).toHaveLength(4);
});
it("recovers an expired claim after remote success before commit", async () => {
  const f = await fixture();
  // Interrupt the result transaction. Only the remote has seen success.
  await pool.query(`CREATE FUNCTION rescue.interrupt() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN RAISE EXCEPTION 'test interruption'; END $$;
 CREATE TRIGGER crash BEFORE UPDATE ON rescue.action_ledger FOR EACH ROW
 WHEN (NEW.state='SUCCEEDED') EXECUTE FUNCTION rescue.interrupt()`);
  try {
    await expect(f.send()).rejects.toThrow("storage");
  } finally {
    await pool.query("DROP TRIGGER crash ON rescue.action_ledger");
  }
  expect(f.remote.size).toBe(1);
  await pool.query(
    "UPDATE rescue.action_ledger SET expires=now()-interval '1 minute' WHERE confirmation=$1 AND state='IN_PROGRESS'",
    [f.confirmation],
  );
  const fresh = new Executor(await f.connect());
  expect(await fresh.resume(f.confirmation)).toBe("SUCCEEDED");
  expect(f.calls).toHaveLength(2);
  expect(f.remote.size).toBe(1);
  expect(
    (await f.store.timeline(item.awb)).filter(
      (e) => e.kind === "action_succeeded",
    ),
  ).toHaveLength(1);
});
it("resumes a failed page, then suppresses the same contact across shipments", async () => {
  const pages: number[] = [];
  const client = new Tms(
    randomUUID(),
    { reserve: async () => 0, pause: async () => {} },
    async (url, init) => {
      if (init?.method === "POST") return syntheticReceipt(url,init);
      const n = Number(new URL(String(url)).searchParams.get("page"));
      pages.push(n);
      if (pages.length === 2) return Response.json({});
      return Response.json(
        n === 1
          ? { data: [item], next_page: 2 }
          : {
              data: [{ ...item, awb: "other", ndr_id: "event-2" }],
              next_page: null,
            },
      );
    },
  );
  const store = await Store.bind(pool, client, secret);
  await expect(store.poll("open")).rejects.toThrow("response");
  await pool.query(
    "UPDATE rescue.sync_checkpoints SET expires=now() WHERE tenant_id=$1",
    [store.tenant],
  );
  await store.poll("open");
  expect(pages).toEqual([1, 2, 2]);
  await transaction(pool, (db) => store.save(db, {
    ...item, awb: "unrelated", ndr_id: "event-3", customer: { phone: "9000000001" },
  }, "open"));
  const anotherTenant = await fixture();
  expect(await store.suppressed("other")).toBe(false);
  await new Executor(store).submit(item.awb, randomUUID(), {
    kind: "opt-out",
    body: {},
  });
  expect(await store.suppressed("other")).toBe(true);
  expect(await store.suppressed("unrelated")).toBe(false);
  expect(await anotherTenant.store.suppressed(item.awb)).toBe(false);
});
it("persists suppression through an outage and reconnect", async () => {
  const f = await fixture();
  f.mode.fail = 4;
  expect(await f.send({ kind: "opt-out", body: {} })).toBe("UNCERTAIN");
  expect(await (await f.connect()).suppressed(item.awb)).toBe(true);
  expect(
    (
      await pool.query(
        "SELECT synced FROM rescue.opt_outs WHERE tenant_id=$1",
        [f.store.tenant],
      )
    ).rows[0].synced,
  ).toBe(false);
  expect(await f.executor.resume(f.confirmation)).toBe("SUCCEEDED");
  expect(f.remote.size).toBe(1);
});
it("records rejected serviceability without a mutation", async () => {
  const f = await fixture();
  f.mode.service = false;
  expect(
    await f.send({
      kind: "address",
      body: {
        line1: "12 Test",
        city: "Fixture",
        landmark: "Gate",
        pincode: "110001",
      },
    }),
  ).toBe("FAILED");
  expect(f.calls).toHaveLength(0);
  expect((await f.store.timeline(item.awb)).map((x) => x.kind)).toContain(
    "serviceability_rejected",
  );
});
