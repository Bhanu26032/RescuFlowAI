import { it, expect, vi, beforeAll, afterAll, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Agent } from "../../src/lib/ai/agent";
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
import { POST as start } from "../../src/app/api/eval/conversations/route";
import { POST as post } from "../../src/app/api/eval/conversations/[id]/messages/route";
vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/db/store", async (original) => ({
  ...(await original<typeof import("../../src/lib/db/store")>()),
  openDatabase: () => pool,
}));
beforeAll(async () => {
  await pool.query(readFileSync("supabase/migrations/003_ai.sql", "utf8"));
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
async function setup() {
  let ms = Date.parse("2026-01-05T03:00Z");
  const clock = () => new Date(ms);
  const writes: string[] = [];
  const mode = { pin: "ok", lose: false };
  const t = new Tms(
    randomUUID(),
    { reserve: async () => 0, pause: async () => {} },
    async (url, init) => {
      if (String(url).includes("pincodes")) {
        if (mode.pin === "down") throw Error("fixture");
        return Response.json({ serviceable: mode.pin === "ok" });
      }
      if (init?.method === "POST") {
        writes.push(String(init.body));
        if (mode.lose) throw Error("lost");
        return Response.json({ success: true });
      }
      return Response.json({ awb: ndr.awb });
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
  expect(f.writes).toHaveLength(4);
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
function configure() {
  vi.stubEnv("ENABLE_EVAL_API", "true");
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
      return Response.json({ items: [ndr], next_page: null });
    if (init.method === "POST") {
      sent.push(auth === "Bearer " + keys[0] ? "first" : "second");
      started.resolve();
      await gate.promise;
      return Response.json({ success: true });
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
