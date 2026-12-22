import { syntheticReceipt } from "../../scripts/synthetic-receipt.mjs";
import { afterAll, beforeAll, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { pool } from "./support";
import { Store, transaction, SharedBudget } from "../../src/lib/db/store";
import { Executor } from "../../src/lib/tms/actions";
import { Tms } from "../../src/lib/tms/client";

import { Conversations } from "../../src/lib/conversations/service";
import {
  history,
  initialize,
  lock,
  change,
} from "../../src/lib/conversations/records";
import {
  explicitStop,
  editBrand,
  seedBrands,
  transition,
} from "../../src/lib/conversations/policy";
import { Handlers } from "../../src/lib/jobs/handlers";
import { Queue } from "../../src/lib/jobs/queue";
vi.mock("server-only", () => ({}));
const seed = process.env.RESCUE_FIXTURE_SEED!;
const migration = (name: string) =>
  readFileSync("supabase/migrations/" + name + ".sql", "utf8");
const upgrade = migration("002_conversations_jobs");
const count = async () =>
  (
    await pool.query(`SELECT (SELECT count(*) FROM rescue.shipments) AS shipments,
 (SELECT count(*) FROM rescue.ndrs) AS ndrs,(SELECT count(*) FROM rescue.action_ledger) AS actions,
 (SELECT count(*) FROM rescue.shipment_events) AS events,(SELECT count(*) FROM rescue.opt_outs) AS stops`)
  ).rows[0];
let before: Record<string, string>;
beforeAll(async () => {
  before = await count();
  await pool.query(upgrade);
});
afterAll(() => pool.end());
it("upgrades a populated 001 database and backfills each open NDR", async () => {
  expect(Number(before.ndrs)).toBeGreaterThan(2000);
  expect(await count()).toEqual(before);
  expect(
    (
      await pool.query(
        "SELECT count(*) FROM rescue.scheduled_jobs WHERE kind='initialize'",
      )
    ).rows[0].count,
  ).toBe(before.ndrs);
});
it("applies both migrations on a second empty database", async () => {
  await pool.query("CREATE DATABASE clean_migration TEMPLATE template0");
  const clean = new Pool({
    host: "127.0.0.1",
    port: Number(process.env.RESCUE_TEST_PORT),
    user: "rescue_test",
    password: process.env.RESCUE_TEST_PASSWORD,
    database: "clean_migration",
  });
  try {
    await clean.query(migration("001_tms"));
    await clean.query(upgrade);
    expect(
      (
        await clean.query(
          "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='rescue'",
        )
      ).rows[0].n,
    ).toBe(18);
    await clean.query(migration("003_ai"));
    await clean.query(migration("004_integrity"));
    expect(
      (
        await clean.query(
          "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='rescue'",
        )
      ).rows[0].n,
    ).toBe(20);
  } finally {
    await clean.end();
  }
}, 20000);
it("starts the compiled worker, reports readiness and drains on shutdown", async () => {
  const key = randomUUID();
  const f = await setup(key);
  await pool.query(
    "UPDATE rescue.scheduled_jobs SET due=now() WHERE conversation_id=$1 AND kind='outreach'",
    [f.id],
  );
  const child = fork("dist/jobs/worker.js", [], {
    execArgv: ["--conditions=react-server"],
    silent: true,
    env: {
      ...process.env,
      DATABASE_URL:
        "postgresql://rescue_test:" +
        process.env.RESCUE_TEST_PASSWORD +
        "@127.0.0.1:" +
        process.env.RESCUE_TEST_PORT +
        "/postgres",
      APP_ENCRYPTION_KEY: seed,
      SESSION_SECRET: randomUUID(),
      TMS_API_KEY: key,
      TMS_BASE_URL: "https://d2fx6o52qv8n2b.cloudfront.net",
      WORKER_POLLING: "false",
      WORKER_CONCURRENCY: "2",
    },
  });
  let ready = false;
  const timer = setTimeout(() => child.kill(), 10000);
  try {
    const code = await new Promise((resolve) => {
      child.once("message", async (message) => {
        ready = message === "ready";
        try {
          for (let i = 0; i < 60; i++) {
            const row = await pool.query(
              "SELECT status FROM rescue.scheduled_jobs WHERE conversation_id=$1 AND kind='outreach'",
              [f.id],
            );
            if (row.rows[0].status === "waiting") break;
            await new Promise((done) => setTimeout(done, 100));
          }
        } finally {
          if (child.connected) child.send("shutdown");
        }
      });
      child.once("exit", resolve);
    });
    expect(ready).toBe(true);
    expect(code).toBe(0);
    expect(
      (
        await pool.query(
          "SELECT status FROM rescue.scheduled_jobs WHERE conversation_id=$1 AND kind='outreach'",
          [f.id],
        )
      ).rows[0].status,
    ).toBe("waiting");
    expect(await f.messages()).toHaveLength(0);
  } finally {
    clearTimeout(timer);
  }
}, 15000);

const draft = vi.fn(async ({ kind }: { kind: string }) => "fixture " + kind);
const sample = {
  ndr_id: "n1",
  awb: "s1",
  reason_code: "COD_NOT_READY" as const,
  brand: "Plum",
  customer: { phone: "9000000000", preferred_language: null },
};
const prepaid = { kind: "payment-mode", body: { mode: "prepaid" } } as const;
async function setup(key: string = randomUUID(), generate = draft) {
  let now = Date.now() + 5000;
  const clock = () => new Date(now);
  const mode = {
    failed: false,
    evidence: false,
    gate: undefined as undefined | (() => Promise<void>),
  };
  const writes: string[] = [];
  let lastKey: string | null = null;
  const tms = new Tms(
    key,
    { reserve: async () => 0, pause: async () => {} },
    async (url, init) => {
      if (String(url).includes("/ndr"))
        return Response.json({ data: [sample, sample], next_page: null });
      if (init?.method === "POST") {
        lastKey = new Headers(init.headers).get("Idempotency-Key");
        writes.push(new URL(String(url)).pathname);
        if (mode.gate) await mode.gate();
        if (mode.failed) throw Error("simulated loss");
        return syntheticReceipt(url,init);
      }
      return Response.json({
        awb: sample.awb,
        timeline: mode.evidence
          ? [
              {
                success: true,
                idempotency_key: lastKey,
                action: "payment-mode",
              },
            ]
          : [],
      });
    },
    { now: () => now, random: () => 0, sleep: async () => {} },
  );
  const s = await Store.bind(pool, tms, seed);
  const service = new Conversations(s, clock),
    accounts = service.accounts;
  const h = new Handlers(s, clock, generate),
    q = h.queue;
  const add = async (n: string, awb: string) => {
    await transaction(pool, (db) =>
      s.save(db, { ...sample, ndr_id: n, awb }, "open"),
    );
    return (
      await pool.query(
        "SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2",
        [s.tenant, n],
      )
    ).rows[0].id as string;
  };
  const ndr = await add("n1", "s1");
  await h.step();
  const id = (
    await pool.query("SELECT id FROM rescue.conversations WHERE tenant_id=$1", [
      s.tenant,
    ])
  ).rows[0].id as string;
  const token = await accounts.issueCustomer(id);
  const state = async () => transaction(pool, (db) => lock(db, s, id));
  const messages = () => history(accounts, id, { customer: token });
  const reply = (text = "details", request: string = randomUUID()) =>
    service.receive(id, token, request, text);
  const operator = async () => {
    const name = "user-" + randomUUID(),
      password = randomUUID();
    await accounts.provision(name, password);
    return accounts.signIn(name, password);
  };
  return {
    s,
    service,
    accounts,
    h,
    q,
    add,
    operator,
    ndr,
    id,
    token,
    state,
    messages,
    reply,
    mode,
    writes,
    clock,
    advance: (minutes: number) => {
      now += minutes * 60000;
    },
  };
}
it("deduplicates initialization and allows a later NDR on the shipment", async () => {
  const a = await setup(),
    b = await setup();
  expect(await initialize(a.s, a.ndr, a.clock())).toBe(a.id);
  expect(await initialize(b.s, a.ndr, b.clock())).toBeNull();
  const next = await a.add("n2", "s1");
  const other = await initialize(a.s, next, a.clock());
  expect(other).toBeTruthy();
  expect(other).not.toBe(a.id);
  expect((await a.state()).preferred).toBeNull();
  expect(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND kind='outreach'",
        [a.s.tenant],
      )
    ).rows[0].n,
  ).toBe(2);
});
it("orders and encrypts messages and deduplicates simultaneous requests", async () => {
  const f = await setup();
  const key = randomUUID();
  await Promise.all([
    f.reply("private marker", key),
    f.reply("private marker", key),
  ]);
  await expect(f.reply("changed", key)).rejects.toThrow("conflict");
  await Promise.all([f.reply("two"), f.reply("three")]);
  expect((await f.messages()).map((x) => x.seq)).toEqual([1, 2, 3]);
  const row = (
    await pool.query(
      "SELECT content FROM rescue.messages WHERE conversation_id=$1 AND seq=1",
      [f.id],
    )
  ).rows[0];
  expect(row.content.includes("private marker")).toBe(false);
});
it("enforces token scope, expiry, revocation and tenant isolation", async () => {
  const a = await setup(),
    b = await setup();
  await expect(
    history(b.accounts, b.id, { customer: a.token }),
  ).rejects.toThrow("invalid");
  await expect(
    history(a.accounts, b.id, { customer: a.token }),
  ).rejects.toThrow("invalid");
  const other = await initialize(a.s, await a.add("n2", "s1"), a.clock());
  await expect(
    history(a.accounts, other!, { customer: a.token }),
  ).rejects.toThrow("invalid");
  await a.accounts.revoke({ customer: a.token });
  await expect(a.reply()).rejects.toThrow("invalid");
  const exp = await a.accounts.issueCustomer(a.id);
  await pool.query(
    "UPDATE rescue.customer_tokens SET expires=now() WHERE conversation_id=$1",
    [a.id],
  );
  await expect(history(a.accounts, a.id, { customer: exp })).rejects.toThrow(
    "invalid",
  );
});
it("rejects terminal and unverified success transitions and concurrent stale decisions", async () => {
  expect(() => transition("CLOSED", "NEW")).toThrow("conflict");
  expect(() => transition("AWAITING_CONFIRMATION", "RESOLVED")).toThrow(
    "conflict",
  );
  const f = await setup();
  await f.reply();
  const v = (await f.state()).version;
  const choices = await Promise.allSettled([
    f.service.detect(f.id, v, "ta"),
    f.service.detect(f.id, v, "hi"),
  ]);
  expect(choices.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const ref = await f.service.propose(f.id, v + 1, prepaid);
  await f.service.accept(f.id, f.token, ref);
  await expect(
    transaction(pool, async (db) =>
      change(
        db,
        f.s,
        await lock(db, f.s, f.id),
        "verified_write",
        f.clock(),
        "RESOLVED",
      ),
    ),
  ).rejects.toThrow("conflict");
});
it("invalidates changed proposals and commits one exact accepted action", async () => {
  const f = await setup();
  await f.reply();
  const propose = async (reason: string) =>
    f.service.propose(f.id, (await f.state()).version, {
      kind: "rto",
      body: { reason },
    });
  const old = await propose("denied"),
    ref = await propose("declined");
  await expect(f.service.accept(f.id, f.token, old)).rejects.toThrow(
    "conflict",
  );
  await Promise.all([
    f.service.accept(f.id, f.token, ref),
    f.service.accept(f.id, f.token, ref),
  ]);
  expect((await f.state()).state).toBe("EXECUTING_ACTION");
  await f.h.step();
  expect(f.writes).toEqual(["/v1/shipments/s1/rto"]);
  expect((await f.state()).state).toBe("RESOLVED");
  await expect(f.reply()).rejects.toThrow("conflict");
  expect(
    (
      await pool.query("SELECT status FROM rescue.confirmations WHERE id=$1", [
        old,
      ])
    ).rows[0].status,
  ).toBe("invalidated");
});
it("keeps unverifiable actions uncertain for operations", async () => {
  const f = await setup();
  await f.reply();
  f.mode.failed = true;
  const ref = await f.service.propose(f.id, 1, prepaid);
  await f.service.accept(f.id, f.token, ref);
  await f.h.step();
  expect((await f.state()).state).toBe("ACTION_UNCERTAIN");
  expect(f.writes).toHaveLength(4);
  const session = await f.operator();
  await f.service.takeover(f.id, session, (await f.state()).version, "review");
  f.mode.evidence = true;
  await f.service.requestEvidence(f.id, session);
  await f.h.step();
  expect(f.writes).toHaveLength(4);
  expect((await f.state()).state).toBe("RESOLVED");
});
it("prevents bypassing approval and withdraws changed details before dispatch", async () => {
  const f = await setup();
  await f.reply();
  const ref = await f.service.propose(f.id, 1, prepaid);
  await f.service.accept(f.id, f.token, ref);
  await expect(new Executor(f.s).resume(ref)).rejects.toThrow("conflict");
  await f.reply("change request");
  await expect(f.service.accept(f.id, f.token, ref)).rejects.toThrow(
    "conflict",
  );
  expect(await f.h.step()).toBe(false);
  expect(f.writes).toHaveLength(0);
  expect((await f.state()).state).toBe("COLLECTING_DETAILS");
  const replacement = await f.service.propose(
    f.id,
    (await f.state()).version,
    prepaid,
  );
  expect(replacement).not.toBe(ref);
});
it("reserves shared request capacity for actions between feed pages", async () => {
  const budget = new SharedBudget(pool),
    hash = randomUUID();
  expect(await budget.reserve(hash, true)).toBe(0);
  await pool.query(
    "UPDATE rescue.rate_limits SET available=now() WHERE credential_hash=$1",
    [hash],
  );
  expect(await budget.reserve(hash, true)).toBeGreaterThan(0);
  expect(await budget.reserve(hash)).toBe(0);
});
it("rejects stale publication after lease replacement during drafting", async () => {
  const f = await setup();
  const old = (await f.q.claim())!;
  const h = new Handlers(f.s, f.clock, async ({ language }) => {
    expect(language).toBe("en");
    f.advance(4);
    await f.h.step();
    return "obsolete fixture";
  });
  await h.run(old);
  expect((await f.messages()).map((x) => x.text)).toEqual(["fixture outreach"]);
});
it("honors a supported pilot preference and blocks further messages after closure", async () => {
  const f = await setup();
  await f.reply();
  await transaction(pool, (db) =>
    f.s.save(
      db,
      {
        ...sample,
        awb: "ta",
        ndr_id: "ta",
        customer: { ...sample.customer, preferred_language: "ta" },
      },
      "open",
    ),
  );
  await f.h.step();
  let selected = "";
  const h = new Handlers(f.s, f.clock, async ({ language }) => {
    selected = language;
    return "fixture";
  });
  await h.step();
  expect(selected).toBe("ta");
  const op = await f.operator();
  await f.service.takeover(f.id, op, 1, "assist");
  await f.service.close(f.id, op, 2);
  await expect(f.reply()).rejects.toThrow("conflict");
  await expect(
    f.service.human(f.id, op, randomUUID(), "fixture"),
  ).rejects.toThrow("conflict");
});
it("leases one job across workers and fences a stale completion", async () => {
  const f = await setup();
  const results = await Promise.all([
    f.q.claim(),
    new Queue(f.s, f.clock).claim(),
  ]);
  const first = results.find(Boolean)!;
  expect(results.filter(Boolean)).toHaveLength(1);
  f.advance(4);
  const fresh = await f.q.claim();
  expect(fresh?.id).toBe(first.id);
  expect(fresh?.lease).not.toBe(first.lease);
  expect(await f.q.finish(first, "done")).toBe(false);
  expect(await f.q.finish(fresh!, "done")).toBe(true);
});
it("backs off, sanitizes errors and dead letters exhausted work", async () => {
  const f = await setup();
  await pool.query(
    "UPDATE rescue.scheduled_jobs SET max_attempts=2 WHERE conversation_id=$1",
    [f.id],
  );
  const first = (await f.q.claim())!;
  await f.q.finish(first, "retry", Error("private marker"));
  expect(await f.q.claim()).toBeNull();
  f.advance(1);
  await f.q.finish((await f.q.claim())!, "retry");
  const row = (
    await pool.query(
      "SELECT status,error_code FROM rescue.scheduled_jobs WHERE id=$1",
      [first.id],
    )
  ).rows[0];
  expect(row).toEqual({ status: "dead", error_code: "handler" });
});
it("seeds only one job per polling stream and preserves webhook dedupe", async () => {
  const f = await setup();
  await f.reply();
  await Promise.all([f.q.schedulePolls(), f.q.schedulePolls()]);
  await f.h.step();
  await f.h.step();
  await f.s.webhook({ type: "ndr.created", awb: "s1", ndr_id: "n1" });
  const counts = await pool.query(
    "SELECT kind,count(*)::int AS n FROM rescue.scheduled_jobs WHERE tenant_id=$1 AND kind IN ('poll_open','poll_closed','initialize') GROUP BY kind",
    [f.s.tenant],
  );
  expect(counts.rows).toHaveLength(3);
  expect(counts.rows.every((r) => r.n === 1)).toBe(true);
});
it("parks missing messaging and records overdue outreach before any reminder", async () => {
  const f = await setup();
  const h = new Handlers(f.s, f.clock);
  await h.step();
  f.advance(31);
  await h.step();
  expect(await f.messages()).toHaveLength(0);
  expect((await f.s.timeline("s1")).map((x) => x.kind)).toContain(
    "outreach_overdue",
  );
  await f.q.wakeMessaging();
  await f.h.step();
  expect(Number((await f.state()).latency_ms)).toBeGreaterThan(1800000);
  expect(await f.messages()).toHaveLength(1);
});
it("publishes exactly once at 45 minutes then escalates 30 minutes later", async () => {
  const f = await setup();
  await f.h.step();
  f.advance(44);
  await f.h.step();
  expect(await f.messages()).toHaveLength(1);
  f.advance(1);
  const j = (await f.q.claim())!;
  await f.h.run(j);
  f.advance(4);
  await f.h.step();
  expect(await f.messages()).toHaveLength(2);
  f.advance(25);
  expect(await f.h.step()).toBe(false);
  f.advance(1);
  await f.h.step();
  expect((await f.state()).state).toBe("ESCALATED");
  expect(await f.service.desk(await f.operator())).toHaveLength(1);
});
it("cancels escalation on reply and prevents a claimed reminder racing a reply", async () => {
  const f = await setup();
  await f.h.step();
  f.advance(45);
  await f.h.step();
  const job = (await f.q.claim())!;
  const h = new Handlers(f.s, f.clock, async () => {
    await f.reply();
    return "fixture reminder";
  });
  await h.run(job);
  expect((await f.messages()).map((x) => x.sender)).toEqual([
    "agent",
    "customer",
  ]);
  expect(await f.q.finish(job, "done")).toBe(false);
  const g = await setup();
  await g.h.step();
  g.advance(45);
  await g.h.step();
  await g.h.step();
  await g.reply();
  g.advance(31);
  expect(await g.h.step()).toBe(false);
  expect((await g.state()).state).toBe("COLLECTING_DETAILS");
});
it("authorizes takeover, suspends reminders, permits human response and revokes sessions", async () => {
  const f = await setup();
  await f.h.step();
  const session = await f.operator();
  await expect(
    f.service.takeover(f.id, randomUUID(), 1, "assist"),
  ).rejects.toThrow("invalid");
  await f.service.takeover(f.id, session, 1, "assist");
  await f.service.human(f.id, session, randomUUID(), "operator fixture");
  await expect(
    f.service.human(f.id, session, randomUUID(), "free delivery"),
  ).rejects.toThrow("invalid");
  f.advance(80);
  expect(await f.h.step()).toBe(false);
  expect(await history(f.accounts, f.id, { session })).toHaveLength(2);
  await f.service.release(f.id, session, (await f.state()).version);
  await f.accounts.revoke({ session });
  await expect(f.service.desk(session)).rejects.toThrow("invalid");
});
it("blocks stale dispatch after takeover and preserves an in-flight outcome", async () => {
  const f = await setup(),
    session = await f.operator();
  await f.reply();
  await f.service.accept(
    f.id,
    f.token,
    await f.service.propose(f.id, 1, prepaid),
  );
  await f.service.takeover(f.id, session, 3, "assist");
  await f.h.step();
  expect(f.writes).toHaveLength(0);
  const g = await setup(),
    op = await g.operator();
  await g.reply();
  await g.service.accept(
    g.id,
    g.token,
    await g.service.propose(g.id, 1, prepaid),
  );
  g.mode.gate = () => g.service.takeover(g.id, op, 3, "assist");
  await g.h.step();
  expect((await g.state()).owner).toBe("human");
  expect((await g.service.desk(op, g.id))[0].action_state).toBe("SUCCEEDED");
});
it("enforces STOP across shipments during outage with zero acknowledgements", async () => {
  const f = await setup();
  await f.h.step();
  const other = await initialize(f.s, await f.add("n2", "s2"), f.clock());
  const session = await f.operator();
  await f.service.takeover(other!, session, 0, "assist");
  f.mode.failed = true;
  await f.reply("STOP");
  await f.reply("STOP");
  await f.h.step();
  f.advance(46);
  await f.h.step();
  expect((await f.state()).state).toBe("OPTED_OUT");
  expect(await f.s.suppressed("s2")).toBe(true);
  expect(await f.messages()).toHaveLength(2);
  expect(f.writes.every((x) => x.endsWith("/opt-out"))).toBe(true);
  expect(f.writes.length).toBeGreaterThan(0);
  await expect(
    f.service.human(other!, session, randomUUID(), "late"),
  ).rejects.toThrow("conflict");
  expect(await initialize(f.s, await f.add("n3", "s3"), f.clock())).toBeNull();
});
it("recognizes only explicit opt-outs", () => {
  for (const input of [
    "STOP",
    "Stop!",
    "unsubscribe",
    "please stop messaging me",
    "message mat bhejo",
    "செய்தி அனுப்ப வேண்டாம்",
  ])
    expect(explicitStop(input)).toBe(true);
  expect(explicitStop("stop wasting my time")).toBe(false);
});
it("restricts brand editing and never lets policy override STOP", async () => {
  const f = await setup();
  await seedBrands(f.s);
  const name = "admin",
    password = randomUUID();
  await f.accounts.provision(name, password, "administrator");
  await expect(f.accounts.signIn(name, randomUUID())).rejects.toThrow(
    "invalid",
  );
  const admin = await f.accounts.signIn(name, password);
  const policy = {
    name: "Plum",
    tone: "formal" as const,
    opening: "brief" as const,
    languages: ["hi" as const],
    actions: [],
    active: true,
  };
  await expect(
    editBrand(f.accounts, await f.operator(), policy),
  ).rejects.toThrow("invalid");
  await editBrand(f.accounts, admin, policy);
  const h = new Handlers(f.s, f.clock, async (input) => {
    expect(input).toMatchObject({
      tone: "formal",
      language: "hi",
      opening: "brief",
    });
    return "fixture";
  });
  await h.step();
  expect(await f.messages()).toHaveLength(1);
  await f.reply();
  await expect(f.service.propose(f.id, 2, prepaid)).rejects.toThrow("invalid");
  await editBrand(f.accounts, admin, { ...policy, active: false });
  await f.reply("STOP");
  expect(await f.s.suppressed("s1")).toBe(true);
}, 15000);
it("stores encrypted evaluator credentials bound to the exact tenant", async () => {
  const key = randomUUID(),
    f = await setup(key);
  await expect(f.accounts.retainEvaluator(f.id, randomUUID())).rejects.toThrow(
    "invalid",
  );
  const ref = await f.accounts.retainEvaluator(f.id, key);
  const row = (
    await pool.query(
      "SELECT * FROM rescue.evaluator_credentials WHERE conversation_id=$1",
      [f.id],
    )
  ).rows[0];
  expect(row.ciphertext.includes(key)).toBe(false);
  expect(row.digest === ref).toBe(false);
  expect((await Store.evaluator(pool, ref, seed)).conversationId).toBe(f.id);
  await expect(Store.evaluator(pool, ref, randomUUID())).rejects.toThrow(
    "storage",
  );
  await f.accounts.deleteEvaluator(f.id);
  await expect(Store.evaluator(pool, ref, seed)).rejects.toThrow("invalid");
});
it("leaves a leased job and protected handle for the next process", async () => {
  const key = "restart-job-fixture",
    f = await setup(key);
  const ref = await f.accounts.retainEvaluator(f.id, key);
  const job = await f.q.claim();
  expect(job?.kind).toBe("outreach");
  // Preserve the test handle encrypted separately from the application schema.
  await pool.query(
    "CREATE TABLE public.fixture_handles (protected bytea,tenant uuid)",
  );
  await pool.query("INSERT INTO public.fixture_handles VALUES($1,$2)", [
    f.s.protect(JSON.stringify(ref), "test-handle"),
    f.s.tenant,
  ]);
});
it("rechecks eligibility when a missing contact arrives on a later sync", async () => {
  const f = await setup();
  await f.reply();
  const record = {
    awb: "late",
    ndr_id: "late",
    reason_code: sample.reason_code,
  };
  await transaction(pool, (db) => f.s.save(db, record, "open"));
  await f.h.step();
  const ndr = await f.add("late", "late");
  await f.h.step();
  expect(
    (
      await pool.query(
        "SELECT id FROM rescue.conversations WHERE tenant_id=$1 AND ndr_id=$2",
        [f.s.tenant, ndr],
      )
    ).rowCount,
  ).toBe(1);
});
it("gives opt-out priority over polling and cancels a claimed outbound job", async () => {
  const f = await setup();
  await f.q.schedulePolls();
  const j = (await f.q.claim())!;
  expect(j.kind).toBe("outreach");
  await f.reply("STOP");
  await f.h.run(j);
  expect((await f.messages()).map((x) => x.sender)).toEqual(["customer"]);
  expect((await f.q.claim())?.kind).toBe("opt_out");
});
it("rejects cross-tenant operators and expired evaluator credentials", async () => {
  const key = randomUUID(),
    f = await setup(key),
    b = await setup();
  const session = await f.operator();
  await expect(b.service.takeover(b.id, session, 0, "test")).rejects.toThrow(
    "invalid",
  );
  await expect(f.accounts.retainEvaluator(b.id, key)).rejects.toThrow(
    "storage",
  );
  const handle = await f.accounts.retainEvaluator(f.id, key);
  await pool.query(
    "UPDATE rescue.evaluator_credentials SET expires=now() WHERE conversation_id=$1",
    [f.id],
  );
  await expect(Store.evaluator(pool, handle, seed)).rejects.toThrow("invalid");
});
