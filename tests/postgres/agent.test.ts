import { syntheticReceipt } from "../../scripts/synthetic-receipt.mjs";
import { it, expect, vi, beforeAll, afterAll, afterEach } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { reconcileOne } from "../../src/lib/jobs/outcomes";
import { fingerprint } from "../../src/lib/conversations/access";
import { Agent } from "../../src/lib/ai/agent";
import { Operations } from "../../src/lib/conversations/operations";
import { desk } from "../../src/lib/ops/http";
import { analytics, listing, filter, type JudgeProgress } from "../../src/lib/ops/queries";
import { setTimeout as delay } from "node:timers/promises";
import {
  configured,
  decide,
  type Provider,
  type Brand,
} from "../../src/lib/ai/provider";
import { Store, SharedBudget, transaction } from "../../src/lib/db/store";
import { initialize, history } from "../../src/lib/conversations/records";
import { Tms } from "../../src/lib/tms/client";
import { pool } from "./support";
import { sample } from "../decisions";
import { customer, snapshot } from "../../src/lib/customer/http";
import { POST as start } from "../../src/app/api/eval/conversations/route";
import { POST as post } from "../../src/app/api/eval/conversations/[id]/messages/route";
import { POST as opsPost } from "../../src/app/api/ops/route";
vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/db/store", async (original) => ({
  ...(await original<typeof import("../../src/lib/db/store")>()),
  openDatabase: () => pool,
}));
beforeAll(async () => {
  await pool.query(readFileSync("supabase/migrations/003_ai.sql", "utf8"));
  await pool.query(
    readFileSync("supabase/migrations/004_integrity.sql", "utf8"),
  );
});
beforeAll(async () => {
  await pool.query(
    readFileSync("supabase/migrations/005_operations.sql", "utf8"),
  );
});
beforeAll(async () => {
  await pool.query(
    readFileSync("supabase/migrations/006_evaluation.sql", "utf8"),
  );
});
afterAll(async () => {
  await pool.end();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const seed = process.env.RESCUE_FIXTURE_SEED!;
const ndr = {
  awb: "synthetic",
  ndr_id: "test",
  reason_code: "COD_NOT_READY" as const,
  customer: { phone: "9" + "0".repeat(9) },
};
const brand: Brand = {
  name: "private",
  actions: ["reattempt"],
  tone: "neutral",
  active: true,
  opening: "brief",
  languages: ["en"],
};
async function setup(key: string = randomUUID()) {
  let ms = Date.parse("2026-01-05T03:00Z");
  const clock = () => new Date(ms);
  const writes: string[] = [];
  const mode = {
    pin: "ok",
    lose: false,
    reject: false,
    proof: "",
    afterMutation: false,
    gate: undefined as undefined | (() => Promise<void>),
    pinGate: undefined as undefined | (() => Promise<void>),
  };
  const keys = new Set<string>();
  const t = new Tms(
    key,
    { reserve: async () => 0, pause: async () => {} },
    async (url, init) => {
      if (String(url).includes("pincodes")) {
        await mode.pinGate?.();
        if (mode.pin === "down") throw Error("fixture");
        return Response.json({
          pincode: String(url).split("/").pop(),
          valid: true,
          serviceable: mode.pin === "ok",
        });
      }
      if (init?.method === "POST") {
        writes.push(String(init.body));
        keys.add(new Headers(init.headers).get("Idempotency-Key")!);
        await mode.gate?.();
        if (mode.afterMutation) return new Response(null, { status: 503 });
        if (mode.lose) throw Error("lost");
        if (mode.reject) return new Response(null, { status: 400 });
        return syntheticReceipt(url, init);
      }
      const proof = {
        action: "reattempt",
        idempotency_key: [...keys][0],
        success: true,
      };
      return Response.json({
        awb: ndr.awb,
        timeline:
          mode.proof === "contradiction"
            ? [proof, { ...proof, success: false }]
            : mode.proof === "valid"
              ? [proof]
              : [],
      });
    },
    { now: () => ms, random: () => 0, sleep: async () => {} },
  );
  const s = await Store.bind(pool, t, seed);
  await transaction(pool, (db) => s.save(db, ndr, "open"));
  const id = (await initialize(
    s,
    (
      await pool.query("select id from rescue.ndrs where tenant_id=$1", [
        s.tenant,
      ])
    ).rows[0].id,
    clock(),
  ))!;
  const calls: string[] = [];
  const d = sample();
  const provider: Provider = {
    name: "isolated",
    model: "fixture",
    limit: 16,
    pricing: { input: 1, output: 2, date: "2026-01-01" },
    async call(input) {
      calls.push(input);
      const k = JSON.parse(input).kind;
      return {
        data:
          k === "reply"
            ? d
            : sample({ intent: k === "outreach" ? "opening" : "reminder" }),
        input: 10,
        output: 5,
      };
    },
  };
  const agent = new Agent(s, provider, clock);
  const token = await agent.service.accounts.issueCustomer(id);
  const send = (text: string, req?: string) =>
    agent.respond(id, token, text, req);
  const state = async () =>
    (await pool.query("select * from rescue.conversations where id=$1", [id]))
      .rows[0];
  return {
    s,
    id,
    agent,
    token,
    keys,
    provider,
    send,
    state,
    mode,
    d,
    calls,
    writes,
    clock,
    advance: (minutes: number) => (ms += minutes * 60000),
    history: () => history(agent.service.accounts, id, { customer: token }),
  };
}
const site = "https://rescue.test";
function browser(agent: Agent, data?: unknown, cookie = "", origin = site) {
  return customer(
    new Request(site + "/api/customer", {
      headers: {
        "x-rescue-chat": "1",
        origin,
        cookie,
        "Content-Type": "application/json",
      },
      method: data ? "POST" : "GET",
      body: data ? JSON.stringify(data) : undefined,
    }),
    agent,
    site,
  );
}
it("rotates once, binds HTTPS session to one tenant, hides shipment and blocks replay", async () => {
  const f = await setup(),
    second = await setup();
  const invite = { invite: f.token };
  expect((await browser(second.agent, invite)).status).toBe(401);
  expect(
    (await browser(f.agent, invite, "", "https://other.test")).status,
  ).toBe(403);
  const res = await browser(f.agent, invite);
  expect(res.status).toBe(200);
  const raw = res.headers.get("set-cookie")!;
  expect(
    raw.startsWith("__Host-rf=") &&
      ["Secure", "SameSite=Strict", "HttpOnly", "Path=/"].every((x) =>
        raw.includes(x),
      ),
  ).toBe(true);
  const cookie = raw.split(";")[0];
  expect((await browser(f.agent, invite)).status).toBe(401);
  expect((await browser(second.agent, undefined, cookie)).status).toBe(401);
  const read = await browser(f.agent, undefined, cookie);
  expect(read.headers.get("cache-control")).toContain("no-store");
  expect(read.headers.get("referrer-policy")).toBe("no-referrer");
  const view = await read.json();
  expect(JSON.stringify(view).includes(ndr.awb)).toBe(false);
  const data = {
    request: randomUUID(),
    version: view.version,
    thread: view.thread,
    command: "help",
    proposal: null,
  };
  expect(
    (await browser(f.agent, { ...data, thread: "a".repeat(64) }, cookie))
      .status,
  ).toBe(401);
  expect(
    (await browser(f.agent, { ...data, command: "confirm" }, cookie)).status,
  ).toBe(409);
  expect((await browser(f.agent, data, cookie)).status).toBe(200);
  expect((await browser(f.agent, data, cookie)).status).toBe(200);
  expect(
    (await (await browser(f.agent, undefined, cookie)).json()).messages,
  ).toHaveLength(1);
});
it("caps chat body, message length and sends while allowing STOP", async () => {
  const f = await setup();
  const res = await browser(f.agent, { invite: f.token });
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = await (await browser(f.agent, undefined, cookie)).json();
  const body = {
    request: randomUUID(),
    version: v.version,
    command: "text",
    thread: v.thread,
    proposal: null,
  };
  expect(
    (await browser(f.agent, { ...body, text: "x".repeat(33000) }, cookie))
      .status,
  ).toBe(413);
  expect(
    (await browser(f.agent, { ...body, text: "x".repeat(4001) }, cookie))
      .status,
  ).toBe(400);
  for (let i = 0; i < 25; i++) {
    const r = await browser(f.agent, { ...body, command: "confirm" }, cookie);
    expect(r.status).toBe(i === 24 ? 429 : 409);
  }
  expect(
    (await browser(f.agent, { ...body, command: "stop" }, cookie)).status,
  ).toBe(200);
  expect((await f.state()).state).toBe("OPTED_OUT");
});
it("reactivates eligible jobs and sends one reminder then escalates", async () => {
  const f = await setup();
  await new Agent(f.s, undefined, f.clock).jobs.step(false);
  await f.agent.jobs.queue.wakeMessaging();
  await f.agent.jobs.step(false);
  f.advance(46);
  await f.agent.jobs.step(false);
  await f.agent.jobs.step(false);
  f.advance(31);
  await f.agent.jobs.step(false);
  expect((await f.state()).state).toBe("ESCALATED");
  expect(await f.history()).toHaveLength(2);
  const usage = await pool.query(
    "select * from rescue.ai_usage where tenant_id=$1",
    [f.s.tenant],
  );
  expect(usage.rowCount).toBe(2);
  expect(Number(usage.rows[0].estimated_usd)).toBeCloseTo(0.00002, 8);
  expect(await snapshot(f.agent, f.id, f.token)).toMatchObject({
    review: "noReply",
    operator: false,
    actions: ["reattempt", "payment-mode"],
  });
  const dashboard = await opsRequest(f.s, await login(f), overview);
  expect(dashboard.status).toBe(200);
  expect(await dashboard.json()).toMatchObject({
    stats: {
      takeovers: 0,
      silence_review: 1,
      resolution_samples: 0,
      average: null,
      series: expect.arrayContaining([expect.objectContaining({ dimension: "Day", help: 0 })]),
    },
  });
  // A provider hint on a clear delivery request must not recreate the escalation.
  f.d.intent = "human";
  f.d.escalate = true;
  await f.send("Tomorrow morning");
  expect(await f.state()).toMatchObject({
    state: "AWAITING_CONFIRMATION",
    owner: "automation",
    escalation: null,
  });
  expect(f.writes).toHaveLength(0);
  expect((await f.history()).filter((m) => m.sender === "agent")).toHaveLength(3);
});
it("keeps an explicit human request in review when a later delivery reply arrives", async () => {
  const f = await setup();
  await f.agent.complete(f.id, "outreach");
  const initial = await snapshot(f.agent, f.id, f.token);
  await f.agent.respond(f.id, f.token, "Talk to a person", randomUUID(), {
    version: initial.version, proposal: null, command: "help",
  });
  expect(await snapshot(f.agent, f.id, f.token)).toMatchObject({
    review: "helpRequested", canAskForHelp: false, actions: [],
  });
  expect(await f.send("Tomorrow morning")).toEqual([]);
  expect(await f.state()).toMatchObject({
    state: "ESCALATED", escalation: "customer_request",
  });
  expect(f.writes).toHaveLength(0);
});
it("does not wake stale NDR outreach", async () => {
  const f = await setup();
  await new Agent(f.s, undefined, f.clock).jobs.step(false);
  await transaction(pool, (db) => f.s.save(db, ndr, "closed"));
  await f.agent.jobs.queue.wakeMessaging();
  expect(
    (
      await pool.query(
        "select status from rescue.scheduled_jobs where conversation_id=$1 and kind='outreach'",
        [f.id],
      )
    ).rows[0].status,
  ).toBe("waiting");
});
it("switches script, replaces proposal, and confirms once across concurrent submissions", async () => {
  const f = await setup();
  f.d.language = "hi";
  expect((await f.send("कल"))[0]).toMatch(/सुबह/);
  f.d.language = "hinglish";
  expect((await f.send("evening"))[0]).toContain("2026-01-06");
  f.d.language = "ta";
  expect((await f.send("இன்று காலை"))[0]).toContain("2026-01-05 · காலை");
  await Promise.all([f.send("ஆம்"), f.send("yes")]);
  expect(f.writes).toHaveLength(1);
  expect(JSON.parse(f.writes[0]).date).toBe("2026-01-05");
});
it("keeps protected references local and resolves them only in the controlled address write", async () => {
  const f = await setup();
  f.d.intent = "address";
  const unique = "CanaryPlace";
  await f.send(
    "address: 7 " + unique + "; landmark: TestBeacon; city: MockCity",
  );
  expect((await f.send("012345"))[0]).toMatch(/six-digit/);
  f.mode.pin = "bad";
  expect((await f.send("654321"))[0]).toMatch(/served/);
  f.mode.pin = "down";
  expect((await f.send("654321"))[0]).toMatch(/retry/);
  expect(f.writes).toHaveLength(0);
  f.mode.pin = "ok";
  expect((await f.send("654321"))[0]).toContain("••••21");
  expect(f.calls.join()).not.toMatch(/CanaryPlace|TestBeacon|MockCity|654321/);
  expect(f.calls[0]).toContain("line1");
  await f.send("yes");
  expect(JSON.parse(f.writes[0])).toMatchObject({
    line1: "7 " + unique,
    city: "MockCity",
    landmark: "TestBeacon",
  });
});
it("closes abuse, redirects unrelated messages and ignores invented consent", async () => {
  const f = await setup();
  f.d.intent = "off_topic";
  expect((await f.send("weather"))[0]).toMatch(/only/);
  f.d.intent = "prepaid";
  await f.send("online");
  f.d.intent = "confirm";
  f.d.confirmation = "yes";
  await f.send("maybe");
  expect(f.writes).toHaveLength(0);
  f.d.abuse = true;
  await f.send("idiot");
  expect((await f.state()).state).toBe("CLOSED");
});
it("requires explicit confirmation of persistent denial", async () => {
  const f = await setup();
  f.d.intent = "deny";
  f.d.refusal = "denied";
  await f.send("never ordered");
  await f.send("I never ordered");
  expect(f.writes).toHaveLength(0);
  await f.send("haan");
  expect(JSON.parse(f.writes[0]).reason).toMatch(/denies/);
});
it("retains uncertain write evidence without claiming prepaid", async () => {
  const f = await setup();
  f.d.intent = "prepaid";
  await f.send("prepaid");
  f.mode.lose = true;
  expect((await f.send("yes"))[0]).toMatch(/can't verify/);
  expect((await f.state()).state).toBe("ACTION_UNCERTAIN");
  expect(await snapshot(f.agent, f.id, f.token)).toMatchObject({
    awaitingPayment: false,
    outcome: null,
  });
  expect(f.writes).toHaveLength(4);
});
it("offers prepaid on a cash shortfall and records awaiting payment only after one confirmed write", async () => {
  const f = await setup();
  expect((await f.send("I don't have cash."))[0]).toContain("pay online");
  expect((await f.state()).confirmation).toBeNull();
  await f.send("Can I pay online?");
  expect((await snapshot(f.agent, f.id, f.token)).proposal?.action)
    .toEqual({ kind: "payment-mode", body: { mode: "prepaid" } });
  expect(f.writes).toHaveLength(0);
  const replies = await Promise.all([f.send("Yes"), f.send("Yes")]);
  expect(replies.flat().every((reply) => reply.includes("Payment is unconfirmed"))).toBe(true);
  expect(f.writes.map((value) => JSON.parse(value))).toEqual([{ mode: "prepaid" }]);
  expect(f.keys.size).toBe(1);
  expect(await snapshot(f.agent, f.id, f.token)).toMatchObject({
    awaitingPayment: true, outcome: "payment-mode",
  });
});
it("does not offer disallowed prepaid and keeps failed mode writes out of awaiting payment", async () => {
  const restricted = await setup();
  await pool.query("UPDATE rescue.brands SET actions=ARRAY['reattempt'] WHERE tenant_id=$1", [restricted.s.tenant]);
  await restricted.send("Switch my order to prepaid.");
  expect((await snapshot(restricted.agent, restricted.id, restricted.token)).proposal).toBeNull();
  expect(restricted.writes).toHaveLength(0);
  const rejected = await setup();
  rejected.mode.reject = true;
  await rejected.send("Switch to prepaid");
  await rejected.send("Yes");
  expect(await snapshot(rejected.agent, rejected.id, rejected.token)).toMatchObject({
    awaitingPayment: false, outcome: null, state: "ESCALATED",
  });
  expect(rejected.writes).toHaveLength(1);
});
it("replaces unsolicited payment credentials before storing a customer turn", async () => {
  const f = await setup();
  const secret = "123456";
  await f.send("My OTP is " + secret);
  expect((await f.history()).some((message) => message.text === "[Payment credentials removed]")).toBe(true);
  expect(JSON.stringify(await f.history()).includes(secret)).toBe(false);
  expect(f.calls.join().includes(secret)).toBe(false);
  expect(f.writes).toHaveLength(0);
});
it.each(["stop", "human", "change"])(
  "discards stale AI after %s",
  async (kind) => {
    const f = await setup();
    const entered = Promise.withResolvers<void>(),
      release = Promise.withResolvers<void>();
    const original = f.provider.call;
    f.provider.call = async (input) => {
      entered.resolve();
      await release.promise;
      return original(input);
    };
    const pending = f.send("tomorrow");
    await entered.promise;
    if (kind === "stop") {
      expect(await f.send("STOP")).toEqual(["Messages stopped."]);
      expect(await f.send("STOP")).toEqual([]);
      expect(f.writes).toHaveLength(1);
    } else if (kind === "human") {
      const a = f.agent.service.accounts,
        pw = randomUUID();
      await a.provision("desk", pw);
      await f.agent.service.takeover(
        f.id,
        await a.signIn("desk", pw),
        (await f.state()).version,
        "review",
      );
    } else {
      f.provider.call = original;
      const r = randomUUID();
      await f.send("today", r);
      expect(await f.send("today", r)).toEqual([]);
    }
    release.resolve();
    await expect(pending).rejects.toThrow("conflict");
    expect(
      (await f.history()).filter((x) => x.sender === "agent"),
    ).toHaveLength(kind === "human" ? 0 : 1);
  },
  15000,
);
async function login(f: Awaited<ReturnType<typeof setup>>) {
  const a = f.agent.service.accounts,
    pw = randomUUID();
  await a.provision("operator", pw);
  return a.signIn("operator", pw);
}
function opsRequest(
  s: Store,
  session: string,
  body: unknown,
  origin = site,
  sandboxSession?: () => Promise<string>,
  sandboxChecks?: string[],
  reports?: Parameters<typeof desk>[4],
) {
  return desk(
    new Request(site + "/api/ops", {
      method: "POST",
      headers: {
        origin,
        "Content-Type": "application/json",
        "x-rescue-ops": "1",
        cookie: "__Host-rf-desk=" + session,
      },
      body: JSON.stringify(body),
    }),
    s,
    site,
    false,
    reports,
    sandboxSession,
    sandboxChecks,
  );
}
const overview = { command: "view", screen: "overview", filters: {} };
it("denies hosted Ops requests without valid gateway proof before database access", async () => {
  vi.stubEnv("RF_RUNTIME", "hosted");
  vi.stubEnv("APP_BASE_URL", site);
  vi.stubEnv("OPS_PROXY_SECRET", "a".repeat(64));
  const response = await opsPost(new Request(site + "/api/ops", {
    method: "POST",
    headers: {
      origin: site, "x-rescue-ops": "1", "x-rescue-operator": "operator",
      "x-rescue-proxy-key": "b".repeat(64), "Content-Type": "application/json",
    },
    body: JSON.stringify(overview),
  }));
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "access_denied" });
});
it("maps a trusted operator name to an active tenant account and preserves its role", async () => {
  const f = await setup();
  const g = await setup();
  await login(f);
  const accounts = f.agent.service.accounts;
  const session = await accounts.issueProxyOperator("operator");
  expect(await transaction(pool, (db) => accounts.operator(db, session)))
    .toMatchObject({ role: "operator" });
  await expect(g.agent.service.accounts.issueProxyOperator("operator"))
    .rejects.toThrow("auth");
  await pool.query("UPDATE rescue.operators SET active=false WHERE tenant_id=$1 AND login='operator'", [f.s.tenant]);
  await expect(transaction(pool, (db) => accounts.operator(db, session)))
    .rejects.toThrow("invalid");
});
it("reports missing Ops configuration and rejects sandbox access outside the local scope", async () => {
  const origin = "http://localhost:3000";
  const request = (host = "localhost:3000") =>
    new Request(origin + "/api/ops", {
      method: "POST",
      headers: { origin, host, "x-rescue-ops": "1", "Content-Type": "application/json" },
      body: JSON.stringify(overview),
    });
  vi.stubEnv("APP_BASE_URL", origin);
  vi.stubEnv("ENABLE_SANDBOX_DESK", "true");
  vi.stubEnv("DATABASE_URL", "");
  const unconfigured = await opsPost(request());
  expect(unconfigured.status).toBe(503);
  expect(await unconfigured.json()).toEqual({
    error: "database_url_missing",
    reference: expect.any(String),
  });
  vi.stubEnv("DATABASE_URL", "not-a-postgresql-url");
  const malformed = await opsPost(request());
  expect(malformed.status).toBe(503);
  expect(await malformed.json()).toEqual({
    error: "database_configuration",
    reference: expect.any(String),
  });
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/rf_app");
  vi.stubEnv("TMS_BASE_URL", "https://d2fx6o52qv8n2b.cloudfront.net");
  vi.stubEnv("TMS_API_KEY", randomUUID());
  vi.stubEnv("APP_ENCRYPTION_KEY", randomUUID());
  vi.stubEnv("SESSION_SECRET", randomUUID());
  vi.stubEnv("RF_RUNTIME", "");
  vi.stubEnv("NODE_ENV", "production");
  const managed = await opsPost(request());
  expect(managed.status).toBe(403);
  expect(await managed.json()).toEqual({ error: "sandbox_loopback_required" });
  vi.stubEnv("NODE_ENV", "development");
  expect((await opsPost(request("external.invalid"))).status).toBe(403);
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/another_database");
  expect((await opsPost(request())).status).toBe(403);
});
it("uses the scoped sandbox operator without a browser session or administrator privileges", async () => {
  const f = await setup();
  const other = await setup();
  await f.agent.complete(f.id, "outreach");
  const token = await f.agent.service.accounts.issueSandboxOperator();
  const session = () => Promise.resolve(token);
  const response = await opsRequest(f.s, "", overview, site, session);
  expect(response.status).toBe(200);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(await response.json()).toMatchObject({ sandbox: true, role: "operator" });
  const open = {
    command: "invitation",
    mode: "open",
    conversation: f.id,
    version: (await f.state()).version,
    request: randomUUID(),
  };
  expect((await opsRequest(f.s, token, open)).status).toBe(400);
  const invitation = await opsRequest(f.s, "", open, site, session);
  expect(invitation.status).toBe(200);
  const { link } = await invitation.json();
  expect(/^https:\/\/rescue\.test\/chat#[\w-]{43}$/.test(link)).toBe(true);
  expect((await browser(f.agent, { invite: new URL(link).hash.slice(1) })).status).toBe(200);
  expect((await f.state()).owner).toBe("automation");
  for (const recordedChecks of [false, true]) {
    const cohort = await opsRequest(f.s, "", {
      ...overview,
      recordedChecks,
    }, site, session, [ndr.ndr_id]);
    expect(cohort.status).toBe(200);
    expect(await cohort.json()).toMatchObject({
      stats: { reports: recordedChecks ? 1 : 0 },
    });
    for (const screen of ["shipments", "inbox"]) {
      const list = await opsRequest(f.s, "", { ...overview, screen, recordedChecks }, site, session, [ndr.ndr_id]);
      expect(list.status).toBe(200);
      expect((await list.json()).rows).toHaveLength(recordedChecks ? 1 : 0);
    }
  }
  expect((await opsRequest(other.s, "", overview, site, session)).status).toBe(403);
  expect((await opsRequest(f.s, "", { command: "brand", policy: brand }, site, session)).status).toBe(403);
  for (const command of ["takeover", "release"]) {
    const { version } = await f.state();
    const result = await opsRequest(f.s, "", {
      command,
      conversation: f.id,
      version,
      request: randomUUID(),
    }, site, session);
    expect(result.status).toBe(200);
    expect((await f.state()).owner).toBe(command === "takeover" ? "human" : "automation");
  }
  const reviewed = await opsRequest(f.s, "", { ...overview, recordedChecks: true }, site, session, [ndr.ndr_id]);
  expect(reviewed.status).toBe(200);
  expect(await reviewed.json()).toMatchObject({
    stats: {
      takeovers: 1,
      series: expect.arrayContaining([expect.objectContaining({ dimension: "Day", help: 1 })]),
    },
  });
});
it("guards the desk against customer, foreign, cross-origin and expired sessions", async () => {
  const f = await setup(),
    g = await setup(),
    session = await login(f);
  expect((await opsRequest(f.s, f.token, overview)).status).toBe(401);
  expect((await opsRequest(g.s, session, overview)).status).toBe(401);
  expect(
    (await opsRequest(f.s, session, overview, "https://another.test")).status,
  ).toBe(403);
  expect(
    (await opsRequest(f.s, session, { command: "brand", policy: brand }))
      .status,
  ).toBe(403);
  await pool.query(
    "UPDATE rescue.operator_sessions SET expires=now() WHERE tenant_id=$1",
    [f.s.tenant],
  );
  expect((await opsRequest(f.s, session, overview)).status).toBe(401);
});
it("enforces desk login budgets and private responses", async () => {
  const f = await setup();
  for (let i = 0; i < 7; i++) {
    const res = await opsRequest(f.s, "", {
      command: "login",
      login: "missing",
      password: randomUUID(),
    });
    expect(res.status).toBe(i === 6 ? 429 : 401);
    expect(res.headers.get("cache-control")).toContain("no-store");
  }
}, 20000);
it("measures contact, response, accepted action and downstream delivery separately", async () => {
  const f = await setup(),
    session = await login(f);
  async function stats() {
    const r = await opsRequest(f.s, session, overview);
    expect(r.status).toBe(200);
    return (await r.json()).stats;
  }
  await f.agent.complete(f.id, "outreach");
  expect(await stats()).toMatchObject({
    outreach: 1,
    outreach_attempted: 1,
    contact_rate: 0,
    rescue_rate: null,
    reattempt_success_rate: null,
    contacted: 0,
    responded: 0,
    average: null,
    median: null,
    outreach_average: null,
    outreach_resolution_samples: 0,
    cost: null,
    known: 0,
  });
  await f.send("tomorrow morning");
  await f.send("Yes");
  await pool.query(
    `UPDATE rescue.ndrs n SET attempted_at=c.resolved_at-interval '30 minutes'
       FROM rescue.conversations c WHERE c.id=$1 AND (n.tenant_id,n.id)=(c.tenant_id,c.ndr_id)`,
    [f.id],
  );
  await pool.query("UPDATE rescue.conversations SET outreach_at=resolved_at-interval '10 minutes' WHERE id=$1", [f.id]);
  expect(await stats()).toMatchObject({
    responded: 1,
    initiated: 1,
    rescued: 0,
    resolved: 1,
    average: 1800,
    median: 1800,
    resolution_samples: 1,
    outreach_average: 600,
    outreach_resolution_samples: 1,
    completed: 0,
  });
  await pool.query(
    "INSERT INTO rescue.shipment_events(tenant_id,shipment_id,event_key,kind,source,at) SELECT tenant_id,shipment_id,'test-delivery','delivery_confirmed','downstream',now()+interval '1 day' FROM rescue.conversations WHERE id=$1",
    [f.id],
  );
  expect(await stats()).toMatchObject({
    rescued: 1,
    contact_rate: 100,
    resolution_rate: 100,
    rescue_rate: 100,
    reattempt_success_rate: 100,
    known: 1,
    completed: 1,
    successful: 1,
  });
});
it("filters the desk shipment list by the TMS feed status", async () => {
  const f = await setup(),
    session = await login(f);
  async function rows(status: "open" | "closed") {
    const res = await opsRequest(f.s, session, {
      command: "view",
      screen: "shipments",
      filters: { status, reason: ndr.reason_code, awb: ndr.awb },
    });
    expect(res.status).toBe(200);
    return (await res.json()).rows;
  }
  expect(await rows("open")).toHaveLength(1);
  expect(await rows("closed")).toHaveLength(0);
  await transaction(pool, (db) => f.s.save(db, ndr, "closed"));
  expect(await rows("open")).toHaveLength(0);
  expect(await rows("closed")).toHaveLength(1);
});
it("audits authorized policy edits, blocks removed actions and protects private history", async () => {
  const f = await setup(),
    a = f.agent.service.accounts,
    pass = randomUUID();
  await a.provision("lead", pass, "administrator");
  const admin = await a.signIn("lead", pass);
  const operator = await login(f);
  await f.agent.complete(f.id, "outreach");
  const record = (await f.state()).ndr_id;
  const detail = { ...overview, screen: "inbox", record };
  const masked = await (await opsRequest(f.s, operator, detail)).json();
  expect(masked.detail.messages[0].text).toBe("Private message");
  expect(
    (await opsRequest(f.s, operator, { ...detail, reveal: true })).status,
  ).toBe(400);
  expect(
    (await opsRequest(f.s, admin, { ...detail, reveal: true })).status,
  ).toBe(200);
  expect(
    (
      await opsRequest(f.s, admin, {
        command: "brand",
        policy: { ...brand, name: "Default", actions: [] },
      })
    ).status,
  ).toBe(200);
  await f.send("tomorrow morning");
  expect((await f.state()).confirmation).toBeNull();
  expect(
    (
      await pool.query(
        "select kind from rescue.desk_audit where tenant_id=$1",
        [f.s.tenant],
      )
    ).rowCount,
  ).toBe(2);
});
it("counts scoped judge progress once and clears review without changing delivery evidence", async () => {
  const f = await setup();
  const actor = randomUUID();
  const source = (await f.state()).ndr_id;
  await pool.query("UPDATE rescue.conversations SET state='ESCALATED',escalation='no_reply' WHERE id=$1", [f.id]);
  const progress: JudgeProgress = {
    source, official: false, state: "RESOLVED", status: "open", resolution: "Simulated",
    owner: "automation", language: "en", issue: null, escalation: null,
    action: "reattempt", execution: "SUCCEEDED", proposal: "reattempt", confirmation: "confirmed", paymentStatus: null,
    activity: new Date(), outreach: 1, contacted: 1, resolved: 1,
  };
  const stats = (live?: JudgeProgress, filters = filter.parse({})) => transaction(pool,
    db => analytics(db, f.s.tenant, actor, filters, [], false, undefined, live));
  const archived = await stats();
  expect(archived).toMatchObject({ reports: 1, shipments: 1, contacted: 0, resolved: 0, silence_review: 1, queue: 1 });
  const live = await stats(progress);
  expect(live).toMatchObject({
    reports: 1, shipments: 1, contacted: 1, resolved: 1, simulated_resolved: 1, verified_resolved: 0, official_resolved: 0,
    silence_review: 0, queue: 0, rescued: archived.rescued, known: archived.known, initiated: archived.initiated,
  });
  expect(live.series).toContainEqual(expect.objectContaining({
    dimension: "Outcome", label: "Simulated resolution", contacted: 1, resolved: 1,
  }));
  expect(await stats(progress, filter.parse({ awb: "excluded" }))).toMatchObject({ shipments: 0, simulated_resolved: 0 });
  const marked = listing(f.s.tenant, actor, filter.parse({ priority: "all" }), undefined, false, undefined, progress);
  expect((await pool.query(marked)).rows).toHaveLength(0);
  const resolved = listing(f.s.tenant, actor, filter.parse({ state: "RESOLVED" }), undefined, false, undefined, progress);
  expect((await pool.query(resolved)).rows).toMatchObject([{
    issue: null, priority: null, resolution: "Simulated", state: "RESOLVED", action: "reattempt", execution: "SUCCEEDED",
  }]);
  const detail = listing(f.s.tenant, actor, filter.parse({}), source, false, undefined, progress);
  expect((await pool.query(detail)).rows).toMatchObject([{
    id: source, escalation: null, state: "RESOLVED", confirmation: "confirmed", execution: "SUCCEEDED",
  }]);
  expect(await stats({ ...progress, official: true, officialAction: "reattempt", resolution: "Verified" })).toMatchObject({
    resolved: 1, verified_resolved: 1, official_resolved: 1, simulated_resolved: 0,
    initiated: 1, scheduled: 1, pending: 1, rescued: archived.rescued, known: archived.known,
  });
  await pool.query("UPDATE rescue.conversations SET replied_at=now(),resolved_at=now() WHERE id=$1", [f.id]);
  expect(await stats(progress)).toMatchObject({ reports: 1, shipments: 1, contacted: 1, resolved: 1 });
});

it("paginates and profiles 2000 persistent NDRs with combined filters", async () => {
  const f = await setup(),
    session = await login(f);
  await pool.query(
    `WITH h AS (INSERT INTO rescue.shipments(tenant_id,awb) SELECT $1,'desk-'||i FROM generate_series(1,2000) i RETURNING *)
 INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,reason,status,brand,preferred)
 SELECT tenant_id,id,awb,'ADDRESS_ISSUE','open','Scale sample','hi' FROM h`,
    [f.s.tenant],
  );
  const filters = {
    language: "hi",
    reason: "ADDRESS_ISSUE",
    brand: "Scale sample",
    resolution: "Pending",
    state: "UNASSIGNED",
  };
  const timings: number[] = [],
    seen = new Set();
  for (let page = 1; page <= 5; page++) {
    const start = performance.now();
    const res = await opsRequest(f.s, session, {
      ...overview,
      screen: "shipments",
      filters: { ...filters, page },
    });
    const data = await res.json();
    timings.push(Math.round(performance.now() - start));
    expect(res.status).toBe(200);
    expect(data.rows).toHaveLength(20);
    for (const r of data.rows) {
      expect(r.total).toBe(2000);
      seen.add(r.id);
    }
  }
  expect(seen.size).toBe(100);
  const sql = listing(f.s.tenant, randomUUID(), filter.parse(filters));
  const plan = (
    await pool.query("EXPLAIN (ANALYZE,BUFFERS) " + sql.text, sql.values)
  ).rows.map((r) => r["QUERY PLAN"] as string);
  writeFileSync(
    process.env.RESCUE_TIMINGS! + ".desk",
    JSON.stringify([
      timings,
      plan.filter((l) => /Execution Time|Planning Time/.test(l)),
      [
        ...new Set(
          plan.flatMap(
            (l) =>
              l.match(
                /(?:Index Only Scan|Index Scan|Seq Scan|Hash Join|Nested Loop|Sort Method: \S+)/g,
              ) ?? [],
          ),
        ),
      ],
    ]),
  );
}, 30000);
it("enriches ordered events once and scopes review and metrics to the operator tenant", async () => {
  const f = await setup(),
    session = await login(f),
    ops = new Operations(f.agent.service.accounts);
  const other = await setup();
  await expect(
    new Operations(other.agent.service.accounts).timeline(session, ndr.awb),
  ).rejects.toThrow("invalid");
  await f.agent.complete(f.id, "outreach");
  await f.send("tomorrow");
  await f.send("morning");
  await f.send("yes, but make it evening");
  expect(f.writes).toHaveLength(0);
  await f.send("That time works.");
  expect(JSON.parse(f.writes[0])).toMatchObject({
    slot: "evening",
    date: "2026-01-06",
  });
  const timeline = await ops.timeline(session, ndr.awb);
  expect(timeline.map((e) => e.kind)).toEqual(
    expect.arrayContaining([
      "ndr_discovered",
      "outreach",
      "customer_message",
      "details_requested",
      "interpreted_reschedule",
      "proposal",
      "proposal_superseded",
      "accepted",
      "action_queued",
      "execution_started",
      "action_succeeded",
      "verified_write",
    ]),
  );
  expect(new Set(timeline.map((e) => e.id)).size).toBe(timeline.length);
  expect(timeline.every((e, i) => !i || e.at >= timeline[i - 1].at)).toBe(true);
  expect(timeline.find((e) => e.kind === "accepted").new_state).toBe(
    "EXECUTING_ACTION",
  );
  expect(
    await ops.list(session, {
      brand: "Default",
      reason: ndr.reason_code,
      state: "RESOLVED",
      awb: ndr.awb,
    }),
  ).toHaveLength(1);
  expect(await ops.list(session, { review: "uncertain" })).toHaveLength(0);
  expect(await ops.metrics(session)).toMatchObject({
    eligible_ndrs: 1,
    shipments: 1,
    responded: 1,
    contacted: 1,
    resolved: 1,
    verified_rescue_actions: 1,
    deliveries: 0,
    unknown_outcomes: 1,
    confirmed_rtos: 0,
  });
  await pool.query(
    "INSERT INTO rescue.shipment_events(tenant_id,shipment_id,kind,source,event_key) SELECT tenant_id,id,'delivery_confirmed','downstream','fixture' FROM rescue.shipments WHERE tenant_id=$1",
    [f.s.tenant],
  );
  expect(await ops.metrics(session)).toMatchObject({
    deliveries: 1,
    rescued: 1,
    unknown_outcomes: 0,
  });
  await expect(
    pool.query(
      "UPDATE rescue.action_ledger SET idem=gen_random_uuid() WHERE tenant_id=$1",
      [f.s.tenant],
    ),
  ).rejects.toThrow("immutable action");
}, 15000);
it.each(["valid", "contradiction"])(
  "requires consistent proof after mutation and 503 responses %s",
  async (proof) => {
    const f = await setup();
    f.mode.afterMutation = true;
    f.mode.proof = proof;
    await f.send("tmrw evng");
    await f.send("Yes, please deliver then.");
    expect(f.keys.size).toBe(1);
    expect(f.writes.length).toBe(4);
    expect((await f.state()).state).toBe(
      proof === "valid" ? "RESOLVED" : "ACTION_UNCERTAIN",
    );
    expect((await f.s.timeline(ndr.awb)).map((x) => x.kind)).toContain(
      "reconciliation_attempted",
    );
  },
);
it("renders unlabelled address for the authorized customer only and rechecks pincode", async () => {
  const f = await setup();
  f.d.intent = "address";
  const addr =
    "Flat 8B, Elm Towers, Cedar Street, North Quarter, near Beacon Gate, Mockville 654321";
  const [review] = await f.send(addr);
  for (const v of [
    "8B",
    "Elm Towers",
    "Cedar Street",
    "North Quarter",
    "Beacon Gate",
    "Mockville",
    "654321",
  ]) {
    expect(review).toContain(v);
    expect(f.calls.join()).not.toContain(v);
  }
  const other = await setup();
  await expect(
    history(f.agent.service.accounts, f.id, { customer: other.token }),
  ).rejects.toThrow("invalid");
  f.mode.pin = "bad";
  await f.send("हाँ, ठीक है।");
  expect(f.writes).toHaveLength(0);
  expect((await f.state()).state).toBe("ESCALATED");
});
it("does not bind time consent to a prepaid proposal", async () => {
  const f = await setup();
  f.d.intent = "prepaid";
  await f.send("prepaid");
  await f.send("That time works.");
  expect(f.writes).toHaveLength(0);
});
it.each([
  "before",
  "proposal",
  "waiting",
  "accepted",
  "remote",
  "resolved",
  "reminder",
  "takeover",
])(
  "fences STOP at %s",
  async (point) => {
    const f = await setup();
    const stop = async () => {
      await f.send("STOP");
    };
    if (point === "before") {
      await stop();
      expect(f.calls.length).toBe(0);
    }
    if (point === "proposal") {
      f.mode.pinGate = stop;
      f.d.intent = "address";
      await expect(
        f.send("7 Oak Street, near Gate, Mockville 654321"),
      ).rejects.toThrow("conflict");
    }
    if (point === "reminder") {
      await f.agent.complete(f.id, "outreach");
      f.advance(46);
      const original = f.provider.call;
      f.provider.call = async (input) => {
        await stop();
        return original(input);
      };
      await f.agent.jobs.step(false);
      await f.agent.jobs.step(false);
    }
    if (point === "takeover") {
      const session = await login(f);
      await Promise.allSettled([
        f.agent.service.takeover(f.id, session, 0, "review"),
        stop(),
      ]);
      await expect(
        f.agent.service.human(f.id, session, randomUUID(), "late"),
      ).rejects.toThrow();
    }
    if (["waiting", "accepted", "remote", "resolved"].includes(point)) {
      await f.send("tomorrow morning");
      if (point === "accepted")
        await f.agent.service.receive(f.id, f.token, randomUUID(), "yes", true);
      if (point === "remote") {
        f.mode.gate = async () => {
          f.mode.gate = undefined;
          await stop();
        };
        await expect(f.send("yes")).rejects.toThrow("conflict");
      } else {
        if (point === "resolved") await f.send("yes");
        await stop();
      }
    }
    expect((await f.state()).state).toBe("OPTED_OUT");
    expect(await f.send("STOP")).toEqual([]);
    const messages = await f.history(),
      index = messages.findIndex((m) => m.text === "STOP");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(
      messages.slice(index + 1).every((m) => m.text === "Messages stopped."),
    ).toBe(true);
    expect(f.writes.filter((body) => body !== "{}")).toHaveLength(
      ["remote", "resolved"].includes(point) ? 1 : 0,
    );
  },
  15000,
);
function configure() {
  vi.stubEnv("ENABLE_EVAL_API", "true");
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", randomUUID());
  vi.stubEnv("OPENAI_MODEL", "fixture");
  vi.stubEnv("APP_ENCRYPTION_KEY", seed);
  vi.stubEnv("SESSION_SECRET", seed + "s");
}
it("blocks replay of a previous receipt after contact suppression", async () => {
  const f = await setup();
  f.d.intent = "prepaid";
  await f.send("prepaid");
  await f.send("yes");
  await pool.query(
    "INSERT INTO rescue.opt_outs(tenant_id,contact) SELECT tenant_id,contact FROM rescue.shipments WHERE tenant_id=$1",
    [f.s.tenant],
  );
  await expect(f.send("yes")).rejects.toThrow("conflict");
  expect(f.writes).toHaveLength(1);
});
it("preserves inbound messages without generating fake replies during an outage", async () => {
  const f = await setup();
  const agent = new Agent(f.s, undefined, f.clock);
  const token = await agent.service.accounts.issueCustomer(f.id);
  await expect(agent.respond(f.id, token, "later")).rejects.toThrow(
    "transient",
  );
  expect((await f.history()).map((m) => m.sender)).toEqual(["customer"]);
  expect(await agent.respond(f.id, token, "STOP")).toEqual([
    "Messages stopped.",
  ]);
});
it("keeps provider choices within current brand permissions", async () => {
  const f = await setup();
  await pool.query(
    "UPDATE rescue.brands SET languages=ARRAY['ta'],actions=ARRAY[]::text[] WHERE tenant_id=$1",
    [f.s.tenant],
  );
  f.d.intent = "prepaid";
  expect((await f.send("online"))[0]).toMatch(/\p{Script=Tamil}/u);
  expect((await f.state()).state).toBe("ESCALATED");
  expect(f.writes).toHaveLength(0);
});
const request = (data: unknown) =>
  new Request("http://localhost/", {
    method: "POST",
    body: JSON.stringify(data),
  });
const message = (id: string, text: string) =>
  post(request({ text }), { params: Promise.resolve({ id }) });
it("gates both endpoints and validates before lookup", async () => {
  vi.stubEnv("ENABLE_EVAL_API", "false");
  expect((await start(request({}))).status).toBe(404);
  expect((await message("x", "test")).status).toBe(404);
  configure();
  expect((await start(request({ awb: "x" }))).status).toBe(400);
  expect((await message(randomUUID(), "test")).status).toBe(400);
});
function model(data: unknown) {
  return Response.json({
    choices: [
      {
        finish_reason: "stop",
        message: { role: "assistant", content: JSON.stringify(data) },
      },
    ],
    usage: { prompt_tokens: 5, completion_tokens: 8 },
  });
}
it("bounds streamed evaluator input and throttles a single capability", async () => {
  configure();
  expect((await message("a".repeat(43), "界".repeat(12000))).status).toBe(413);
  const f = await setup(),
    key = "t".repeat(43);
  const { fingerprint } = await import("../../src/lib/conversations/access");
  await pool.query("INSERT INTO rescue.evaluator_limits VALUES($1,now(),60)", [
    fingerprint(key),
  ]);
  expect((await message(key, "later")).status).toBe(429);
  expect(f.writes).toHaveLength(0);
});
it("coordinates a synchronous caller and independent worker on a single claim", async () => {
  const f = await setup();
  await f.send("tomorrow morning");
  await f.agent.service.receive(f.id, f.token, randomUUID(), "yes", true);
  const ref = (await f.state()).confirmation;
  const worker = new Agent(f.s, f.provider, f.clock);
  f.mode.gate = async () => {
    await delay(80);
  };
  await Promise.all([
    worker.jobs.step(false),
    f.agent.complete(f.id, "action", ref),
  ]);
  expect(f.writes.length).toBe(1);
  expect((await f.state()).state).toBe("RESOLVED");
});
it("measures evaluator route scenarios with isolated SDK and TMS transports", async () => {
  configure();
  const timings: Record<string, number> = {};
  let phase = "",
    writes = 0;
  vi.spyOn(SharedBudget.prototype, "reserve").mockResolvedValue(0);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).includes("api.openai.com")) {
      if (phase === "provider") await delay(120);
      const k = JSON.parse(
        JSON.parse(String(init.body)).messages[1].content,
      ).kind;
      return model(
        sample({ intent: k === "outreach" ? "opening" : "prepaid" }),
      );
    }
    if (String(url).includes("/ndr?"))
      return Response.json({ data: [ndr], next_page: null });
    if (init.method === "POST") {
      writes++;
      if (phase === "tms") await delay(120);
      if (phase === "limited" && writes === 1)
        return new Response(null, {
          status: 429,
          headers: { "Retry-After": "1" },
        });
      if (phase === "loss" && writes === 1) throw Error("lost");
      return syntheticReceipt(url, init);
    }
    return Response.json({ awb: ndr.awb });
  });
  for (phase of [
    "normal",
    "provider",
    "tms",
    "limited",
    "loss",
    "concurrent",
    "contention",
  ]) {
    const key = randomUUID();
    writes = 0;
    const launched = await start(request({ awb: ndr.awb, tms_api_key: key }));
    expect(launched.status).toBe(200);
    const response = await launched.json();
    expect(response).toEqual({
      conversation_id: expect.any(String),
      messages: [{ text: expect.any(String) }],
    });
    const handle = response.conversation_id;
    const begin = performance.now();
    expect((await message(handle, "prepaid")).status).toBe(200);
    if (phase === "contention") {
      const { conversationId } = await Store.evaluator(pool, handle, seed);
      const connection = await pool.connect();
      await connection.query("BEGIN");
      await connection.query(
        "SELECT id FROM rescue.conversations WHERE id=$1 FOR UPDATE",
        [conversationId],
      );
      void delay(120).then(async () => {
        await connection.query("COMMIT");
        connection.release();
      });
    }
    const results = await Promise.all(
      Array.from({ length: phase === "concurrent" ? 2 : 1 }, () =>
        message(handle, "yes"),
      ),
    );
    for (const r of results) {
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({
        messages: [{ text: expect.stringContaining("unconfirmed") }],
      });
    }
    expect(writes).toBe(["loss", "limited"].includes(phase) ? 2 : 1);
    timings[phase] = Math.round(performance.now() - begin);
  }
  writeFileSync(process.env.RESCUE_TIMINGS!, JSON.stringify(timings));
}, 20000);
it("uses exact contracts, separates credentials, masks SDK requests and waits for a verified write", async () => {
  configure();
  vi.spyOn(SharedBudget.prototype, "reserve").mockResolvedValue(0);
  const keys = [randomUUID(), randomUUID()],
    sent: string[] = [],
    calls: string[] = [];
  const gate = Promise.withResolvers<void>(),
    started = Promise.withResolvers<void>();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).includes("api.openai.com")) {
      calls.push(String(init.body));
      const k = JSON.parse(
        JSON.parse(String(init.body)).messages[1].content,
      ).kind;
      return model(
        sample({ intent: k === "outreach" ? "opening" : "prepaid" }),
      );
    }
    const auth = new Headers(init.headers).get("authorization");
    if (!keys.some((k) => auth === "Bearer " + k)) throw Error("invalid");
    if (String(url).includes("/ndr?"))
      return Response.json({ data: [ndr], next_page: null });
    if (init.method === "POST") {
      sent.push(auth === "Bearer " + keys[0] ? "first" : "second");
      started.resolve();
      await gate.promise;
      return syntheticReceipt(url, init);
    }
    return Response.json({ awb: ndr.awb });
  });
  const handles = [];
  for (const key of keys) {
    const res = await start(request({ awb: ndr.awb, tms_api_key: key }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({
      conversation_id: expect.any(String),
      messages: [{ text: expect.stringContaining("online") }],
    });
    handles.push(data.conversation_id);
  }
  expect(handles[0]).not.toEqual(handles[1]);
  const canary = randomUUID();
  await message(
    handles[1],
    "PrivateName " + canary + " test@example.invalid " + ndr.customer.phone,
  );
  expect(
    [
      canary,
      ...keys,
      ...handles,
      ndr.customer.phone,
      "PrivateName",
      "example.invalid",
    ].every((x) => !calls.join().includes(x)),
  ).toBe(true);
  expect(
    (await (await message(handles[1], "switch to prepaid")).json()).messages[0]
      .text,
  ).toContain("Switch");
  let returned = false;
  const pending = message(handles[1], "yes").then((r) => {
    returned = true;
    return r;
  });
  await started.promise;
  expect(returned).toBe(false);
  gate.resolve();
  expect(await (await pending).json()).toEqual({
    messages: [{ text: expect.stringContaining("Payment is unconfirmed") }],
  });
  expect(sent).toEqual(["second"]);
}, 15000);
it("keeps a pending action isolated from a failed usage commit", async () => {
  const f = await setup();
  await pool.query(
    "CREATE FUNCTION public.fail_usage() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER fail_usage BEFORE INSERT ON rescue.ai_usage FOR EACH ROW EXECUTE FUNCTION public.fail_usage()",
  );
  try {
    await expect(f.send("tomorrow morning")).rejects.toThrow("storage");
    expect(f.writes).toHaveLength(0);
    expect(await f.history()).toHaveLength(1);
  } finally {
    await pool.query(
      "DROP TRIGGER fail_usage ON rescue.ai_usage; DROP FUNCTION public.fail_usage()",
    );
  }
});
it("honors a provider cooldown longer than the retry budget", async () => {
  const f = await setup();
  configure();
  const mock = vi.fn(
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  vi.stubGlobal("fetch", mock);
  await expect(
    decide(f.s, f.id, configured()!, {
      kind: "reply",
      language: "en",
      reason: ndr.reason_code,
      state: "COLLECTING_DETAILS",
      brand,
      now: f.clock(),
    }),
  ).rejects.toThrow("transient");
  expect(mock).toHaveBeenCalledTimes(1);
});
it.each([401, 404, 429, 500, 200, 408])(
  "sanitizes SDK failure %s and bounds attempts",
  async (status) => {
    const f = await setup();
    configure();
    const mock = vi.fn(async () =>
      status === 200
        ? model({ invalid: true })
        : new Response("private diagnostic", { status }),
    );
    vi.stubGlobal("fetch", mock);
    await expect(
      decide(f.s, f.id, configured()!, {
        kind: "reply",
        language: "en",
        reason: ndr.reason_code,
        state: "COLLECTING_DETAILS",
        brand,
        now: f.clock(),
      }),
    ).rejects.toThrow("transient");
    expect(mock).toHaveBeenCalledTimes(
      [429, 500, 408].includes(status) ? 2 : 1,
    );
    expect(
      (
        await pool.query(
          "select count(*) from rescue.ai_usage where conversation_id=$1",
          [f.id],
        )
      ).rows[0].count,
    ).toBe(String(mock.mock.calls.length));
  },
);

import { beat, heartbeatStatus } from "../../src/lib/jobs/heartbeat";
it("returns aggregate evaluation results only to an authorized reporting session", async () => {
  const f = await setup();
  const operator = await login(f);
  const accounts = f.agent.service.accounts;
  const password = randomUUID();
  await accounts.provision("report-admin", password, "administrator");
  const admin = await accounts.signIn("report-admin", password);
  const id = randomUUID();
  const stats = { total: 4, passed: 3, failed: 1, costUsd: 0, perRescued: null };
  await pool.query("INSERT INTO rescue.evaluation_runs(id,mode,status,summary) VALUES($1,'genuine','completed',$2)", [id, {
    model: "test-model", split: "all", stats,
    rows: [{ text: "private-case-marker" }], failures: [{ index: 1 }],
    usage: { requests: 4, calls: [{ text: "private-usage-marker" }] },
  }]);
  const screen = { ...overview, screen: "evaluation" };
  const report = { pool };
  expect((await opsRequest(f.s, operator, screen, site, undefined, undefined, report)).status).toBe(403);
  const response = await opsRequest(f.s, admin, screen, site, undefined, undefined, report);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.evaluationConfigured).toBe(true);
  expect(body.runs.find((run: { id: string }) => run.id === id)?.summary).toEqual({
    model: "test-model", split: "all", stats, usage: { requests: 4 },
    reserved: { total: null, passed: null },
  });
});
it("limits evaluation history to admins and detects stale workers", async () => {
  const f = await setup(),
    session = await login(f);
  expect(
    (await opsRequest(f.s, session, { ...overview, screen: "evaluation" }))
      .status,
  ).toBe(403);
  const read = async () =>
    (
      await (
        await opsRequest(f.s, session, { ...overview, screen: "system" })
      ).json()
    ).health.worker;
  expect(await read()).toBe("Unavailable");
  await beat(f.s);
  const applicationClock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 60_000);
  try {
    expect(await read()).toBe("Available");
  } finally {
    applicationClock.mockRestore();
  }
  await pool.query(
    "UPDATE rescue.worker_heartbeats SET seen_at=clock_timestamp()-interval '46 seconds' WHERE tenant_id=$1",
    [f.s.tenant],
  );
  expect(await read()).toBe("Stale");
  expect(heartbeatStatus(new Date(0), 45000)).toBe("Stale");
  await beat(f.s);
  expect(await read()).toBe("Available");
});
it("serializes evaluation launches and rejects replayed IDs", async () => {
  const a = await pool.connect(),
    b = await pool.connect();
  try {
    const sql = "SELECT pg_try_advisory_lock(823008) ok";
    expect((await a.query(sql)).rows[0].ok).toBe(true);
    expect((await b.query(sql)).rows[0].ok).toBe(false);
    const insert =
      "INSERT INTO rescue.evaluation_runs(id,mode,status) VALUES('aaaaaaaa-bbbb-cccc-dddd-000000000001','controlled','failed')";
    await a.query(insert);
    await expect(b.query(insert)).rejects.toMatchObject({ code: "23505" });
  } finally {
    a.release(true);
    b.release(true);
  }
});

it("uses configured greetings and suspends inactive brand outreach while honoring STOP", async () => {
  const f = await setup();
  await pool.query(
    "UPDATE rescue.brands SET tone='formal',opening='brief' WHERE tenant_id=$1",
    [f.s.tenant],
  );
  expect(await f.agent.complete(f.id, "outreach")).toContain("Dear customer");
  const other = await setup();
  await pool.query("UPDATE rescue.brands SET active=false WHERE tenant_id=$1", [
    other.s.tenant,
  ]);
  await expect(other.agent.complete(other.id, "outreach")).rejects.toThrow();
  expect(other.calls).toHaveLength(0);
  await other.send("STOP");
  expect((await other.state()).state).toBe("OPTED_OUT");
});

it.each([
  [
    "prepaid",
    "I did not have cash, can I pay online instead?",
    "Yes, correct",
    "payment-mode",
  ],
  ["deny", "Maine order nahi kiya", "Haan sahi hai", "rto"],
  ["reschedule", "कल सुबह", "हाँ, सही है", "reattempt"],
  [
    "address",
    "address: 12 Test Way; landmark: Test Park; city: Test City; pin 12345",
    "ஆம், சரி",
    "address",
  ],
] as const)(
  "binds natural approval to a single persisted %s write",
  async (intent, text, consent, kind) => {
    const f = await setup();
    f.d.intent = intent;
    if (intent === "deny") f.d.refusal = "denied";
    await f.send(text);
    if (intent === "address") {
      expect((await f.state()).confirmation).toBeNull();
      await f.send("Sorry, 110001 hai");
      expect(f.calls.join()).not.toMatch(/Test Way|Test Park|110001/);
    }
    const c = await f.state();
    expect(c.state).toBe("AWAITING_CONFIRMATION");
    expect(
      (
        await pool.query(
          "SELECT status,kind,version FROM rescue.confirmations WHERE id=$1 AND conversation_id=$2",
          [c.confirmation, f.id],
        )
      ).rows,
    ).toEqual([{ status: "proposed", kind, version: c.version }]);
    expect(f.writes).toHaveLength(0);
    const replies = await Promise.all([f.send(consent), f.send(consent)]);
    expect(f.writes).toHaveLength(1);
    if (intent === "prepaid")
      expect(replies.flat().join()).toContain("Payment is unconfirmed");
    expect(
      (
        await pool.query(
          "SELECT state,kind FROM rescue.action_ledger WHERE confirmation=$1 AND conversation_id=$2",
          [c.confirmation, f.id],
        )
      ).rows,
    ).toEqual([{ state: "SUCCEEDED", kind }]);
    expect((await f.state()).state).toBe("RESOLVED");
  },
);
it("ignores approval without a proposal and cannot revive a superseded booking", async () => {
  const f = await setup();
  await f.send("Yes, correct");
  expect(f.writes).toHaveLength(0);
  await f.send("Tomorrow morning");
  const old = (await f.state()).confirmation;
  await f.send("Yes, tomorrow evening instead");
  expect(f.writes).toHaveLength(0);
  await expect(f.agent.service.accept(f.id, f.token, old)).rejects.toThrow(
    "conflict",
  );
  expect((await f.state()).confirmation).not.toBe(old);
  await f.send("Yes, correct");
  expect(f.writes.map((body) => JSON.parse(body).slot)).toEqual(["evening"]);
});

async function manager(f: Awaited<ReturnType<typeof setup>>) {
  const a = f.agent.service.accounts,
    pw = randomUUID();
  await a.provision("manager", pw, "supervisor");
  const session = await a.signIn("manager", pw);
  return async (mode: string) =>
    opsRequest(f.s, session, {
      command: "invitation",
      mode,
      request: randomUUID(),
      conversation: f.id,
      version: (await f.state()).version,
    });
}
it("binds a generated invitation, audits distribution, rotates once and revokes browser access", async () => {
  const f = await setup(),
    g = await setup(),
    manage = await manager(f);
  const link = async (mode: string) =>
    String((await (await manage(mode)).json()).link).split("#")[1];
  const raw = await link("issue");
  expect(Boolean(raw && raw.length === 43)).toBe(true);
  expect((await manage("distributed")).status).toBe(200);
  expect((await browser(g.agent, { invite: raw })).status).toBe(401);
  const both = await Promise.all([
    browser(f.agent, { invite: raw }),
    browser(f.agent, { invite: raw }),
  ]);
  expect(both.map((x) => x.status).sort()).toEqual([200, 401]);
  const cookie = both
    .find((x) => x.ok)!
    .headers.get("set-cookie")!
    .split(";")[0];
  expect((await browser(f.agent, undefined, cookie)).status).toBe(200);
  expect((await manage("issue")).status).toBe(409);
  const next = await link("rotate");
  expect((await browser(f.agent, undefined, cookie)).status).toBe(401);
  expect((await manage("revoke")).status).toBe(200);
  expect((await browser(f.agent, { invite: next })).status).toBe(401);
  const events = await f.s.timeline(ndr.awb);
  expect(events.map((e) => e.kind)).toEqual(
    expect.arrayContaining([
      "invitation_generated",
      "invitation_distributed",
      "invitation_revoke",
    ]),
  );
  expect(JSON.stringify(events).includes(raw)).toBe(false);
});
it("retains messages after expiry and rejects invitation reissue after STOP", async () => {
  const f = await setup(),
    manage = await manager(f);
  await f.agent.complete(f.id, "outreach");
  const raw = (await (await manage("issue")).json()).link.split("#")[1];
  await pool.query(
    "UPDATE rescue.customer_tokens SET expires=now() WHERE tenant_id=$1 AND digest<>$2",
    [f.s.tenant, fingerprint(f.token)],
  );
  expect((await browser(f.agent, { invite: raw })).status).toBe(401);
  expect((await f.history()).length).toBeGreaterThan(0);
  await f.send("STOP");
  expect((await manage("rotate")).status).toBe(409);
});
it("limits invitation access to a case owner or supervisor during takeover", async () => {
  const f = await setup(),
    session = await login(f);
  const issue = async () =>
    opsRequest(f.s, session, {
      command: "invitation",
      mode: "issue",
      conversation: f.id,
      version: (await f.state()).version,
      request: randomUUID(),
    });
  expect((await issue()).status).toBe(400);
  await f.agent.service.takeover(
    f.id,
    session,
    (await f.state()).version,
    "Review",
  );
  expect((await issue()).status).toBe(200);
  expect((await f.state()).owner).toBe("human");
});
it("keeps unknown brands review-only until administrator onboarding", async () => {
  const f = await setup();
  const item = { ...ndr, brand: "Unconfigured", awb: "new", ndr_id: "new" };
  await transaction(pool, (db) => f.s.save(db, item, "open"));
  const nid = (
    await pool.query(
      "SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id='new'",
      [f.s.tenant],
    )
  ).rows[0].id;
  const id = await initialize(f.s, nid, f.clock());
  const actions = async () =>
    (
      await pool.query(
        "SELECT actions FROM rescue.brands WHERE tenant_id=$1 AND name='Unconfigured'",
        [f.s.tenant],
      )
    ).rows[0].actions;
  expect(await actions()).toEqual([]);
  const a = f.agent.service.accounts,
    pw = randomUUID();
  await a.provision("lead", pw, "administrator");
  const session = await a.signIn("lead", pw);
  expect(
    (
      await opsRequest(f.s, session, {
        command: "brand",
        policy: { ...brand, name: item.brand },
      })
    ).status,
  ).toBe(200);
  expect(await initialize(f.s, nid, f.clock())).toBe(id);
  expect(await actions()).toEqual(["reattempt"]);
});
it("recognizes generic payment intent without exposing handles or bypassing confirmation", async () => {
  const f = await setup();
  await f.send("Can I pay through UPI for this parcel?");
  expect((await f.state()).state).toBe("AWAITING_CONFIRMATION");
  expect(f.writes).toHaveLength(0);
  expect(f.calls.some((x) => /upi/i.test(x))).toBe(false);
  await f.send("yes");
  expect(JSON.parse(f.writes[0])).toEqual({ mode: "prepaid" });
});
it("closes Tamil direct abuse and redirects sport without booking", async () => {
  const f = await setup();
  await f.send("இன்றைய கிரிக்கெட் போட்டியில் வெற்றி யாருக்கு?");
  expect((await f.state()).confirmation).toBeNull();
  await f.send("நீ ஒரு முட்டாள்!");
  expect((await f.state()).state).toBe("CLOSED");
  expect(f.writes).toHaveLength(0);
});
it("reconciles only eligible actions, rejecting stale evidence and duplicate terminal events", async () => {
  const f = await setup(),
    session = await login(f);
  const stats = async () =>
    (await (await opsRequest(f.s, session, overview)).json()).stats;
  expect(await reconcileOne(f.s)).toBe(false);
  await f.send("tomorrow morning");
  await f.send("yes");
  await pool.query(
    "UPDATE rescue.action_ledger SET updated_at=now()-interval '10 minutes' WHERE tenant_id=$1",
    [f.s.tenant],
  );
  const reset = () =>
    pool.query(
      "UPDATE rescue.shipment_events SET at=now()-interval '1 day' WHERE tenant_id=$1 AND kind='outcome_check'",
      [f.s.tenant],
    );
  expect(await reconcileOne(f.s)).toBe(true);
  expect(await stats()).toMatchObject({
    pending: 1,
    scheduled: 1,
    rescued: 0,
    known: 0,
    contacted: 1,
  });
  expect(await reconcileOne(f.s)).toBe(false);
  await reset();
  await reconcileOne(f.s, () => ({
    kind: "delivery_confirmed",
    at: new Date(0),
  }));
  expect((await stats()).known).toBe(0);
  await reset();
  const check = () =>
    reconcileOne(f.s, () => ({ kind: "delivery_confirmed", at: new Date() }));
  expect((await Promise.all([check(), check()])).filter(Boolean)).toHaveLength(
    1,
  );
  await reset();
  expect(await check()).toBe(false);
  expect(await stats()).toMatchObject({
    pending: 0,
    rescued: 1,
    successful: 1,
    completed: 1,
    known: 1,
  });
});
it("keeps RTO initiation distinct from a confirmed return", async () => {
  const f = await setup(),
    session = await login(f);
  f.d.intent = "deny";
  f.d.refusal = "denied";
  await f.send("never ordered");
  await f.send("I never ordered");
  await f.send("yes");
  const stats = async () =>
    (await (await opsRequest(f.s, session, overview)).json()).stats;
  expect(await stats()).toMatchObject({
    rto_started: 1,
    returned: 0,
    rescued: 0,
  });
  await pool.query(
    "UPDATE rescue.action_ledger SET updated_at=now()-interval '10 minutes' WHERE tenant_id=$1",
    [f.s.tenant],
  );
  await reconcileOne(f.s, () => ({ kind: "rto_confirmed", at: new Date() }));
  expect(await stats()).toMatchObject({ returned: 1, rescued: 0, known: 1 });
});

it("persists a private invitation for the restart suite", async () => {
  const f = await setup("audit-restart"),
    manage = await manager(f),
    ref = (await (await manage("issue")).json()).link.split("#")[1];
  await pool.query(
    "CREATE TABLE public.restart_access (tenant uuid,secured bytea)",
  );
  await pool.query("INSERT INTO public.restart_access VALUES($1,$2)", [
    f.s.tenant,
    f.s.protect(JSON.stringify({ ref, id: f.id }), "restart-invite"),
  ]);
});

import { validDays } from "../../src/lib/security/gateway";
it.each([
  [
    "en",
    "FUTURE_DELIVERY_REQUESTED",
    [validDays(new Date()).at(-1)! + " morning", "evening", "yes"],
    "reattempt",
  ],
  [
    "hi",
    "ADDRESS_ISSUE",
    [
      "12 Lab Road, near Test Park, city: Delhi, 000000",
      "999999",
      "110001",
      "हाँ",
    ],
    "address",
  ],
  [
    "hinglish",
    "COD_NOT_READY",
    ["UPI se pay karna hai", "haan"],
    "payment-mode",
  ],
  ["ta", "CUSTOMER_REFUSED", ["திருப்பி அனுப்புங்கள்", "ஆம்"], "rto"],
  ["ta", "CUSTOMER_NOT_REACHABLE", ["STOP"], "opt-out"],
] as const)(
  "uses genuine local inference and isolated HTTP receipts in %s for %s",
  async (lang, reason, turns, action) => {
    configure();
    vi.stubEnv("AI_PROVIDER", "local");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "");
    const key = randomUUID(),
      keys = new Set<string>();
    const row = {
      ...ndr,
      brand: "Plum",
      reason_code: reason,
      customer: { ...ndr.customer, preferred_language: lang },
    };
    const pins: string[] = [];
    let writes = 0,
      other = false,
      confirmed = false;
    vi.spyOn(SharedBudget.prototype, "reserve").mockResolvedValue(0);
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      if (new Headers(init.headers).get("authorization") !== "Bearer " + key) {
        other = true;
        throw Error("scope");
      }
      if (path === "/v1/ndr")
        return Response.json({ data: [row], next_page: null });
      if (path.includes("pincodes/")) {
        const pincode = path.split("/").at(-1)!;
        pins.push(pincode);
        return Response.json({
          pincode,
          valid: true,
          serviceable: pincode !== "999999",
        });
      }
      if (init.method === "POST") {
        if (!path.endsWith("/" + action) || !confirmed) other = true;
        keys.add(new Headers(init.headers).get("Idempotency-Key")!);
        writes++;
        if (action === "reattempt") {
          if (JSON.parse(String(init.body)).slot !== "evening") other = true;
          if (writes === 1) throw Error("discarded");
        }
        return syntheticReceipt(url, init);
      }
      return Response.json({ awb: ndr.awb });
    });
    const launched = await start(request({ awb: ndr.awb, tms_api_key: key }));
    expect(launched.status).toBe(200);
    const { conversation_id: id } = await launched.json();
    expect(id).toMatch(/^[\w-]{43}$/);
    for (const [i, text] of turns.entries()) {
      confirmed = i === turns.length - 1;
      const res = await message(id, text);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        messages: [{ text: expect.any(String) }],
      });
      if (!confirmed) expect(writes).toBe(0);
    }
    expect(other).toBe(false);
    expect(keys.size).toBe(1);
    if (action === "address")
      expect(pins).toEqual(["999999", "110001", "110001"]);
    const { conversationId } = await Store.evaluator(pool, id, seed);
    expect(
      (
        await pool.query(
          "select provider,estimated_usd::int cost from rescue.ai_usage where conversation_id=$1",
          [conversationId],
        )
      ).rows[0],
    ).toEqual({ provider: "local", cost: 0 });
    expect(
      (
        await pool.query(
          "SELECT a.state FROM rescue.action_ledger a JOIN rescue.conversations c ON (a.tenant_id,a.shipment_id)=(c.tenant_id,c.shipment_id) WHERE c.id=$1",
          [conversationId],
        )
      ).rows[0]?.state,
    ).toBe("SUCCEEDED");
  },
);
