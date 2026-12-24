import { randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { forwardJudgeRequest } from "../../src/lib/ops/judge-bridge";
import { handler } from "../../src/lib/ops/judge-lambda";
import { judgeDatabaseDesk, judgeDatabaseReady } from "../../src/lib/ops/judge-database";
import { judgeTransport } from "../../src/lib/tms/synthetic";

vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/ops/judge-database", () => ({
  judgeDatabaseDesk: vi.fn(async () => Response.json({ publicDemo: true })),
  judgeDatabaseReady: vi.fn(async () => Response.json({ ready: true })),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("authenticates and bounds Lambda requests before reading from PostgreSQL", async () => {
  const key = randomBytes(32).toString("hex");
  vi.stubEnv("JUDGE_BRIDGE_KEY", key);
  vi.stubEnv("APP_BASE_URL", "https://judges.example.invalid");
  const headers = { "x-rescue-bridge-key": key };
  expect((await handler({ routeKey: "GET /ready" })).statusCode).toBe(403);
  expect((await handler({ routeKey: "GET /customer", headers })).statusCode).toBe(400);
  expect((await handler({ routeKey: "POST /official-start", headers, body: "{}", requestContext: {} })).statusCode).toBe(403);
  expect((await handler({ routeKey: "GET /evaluator-ready", headers, requestContext: {} })).statusCode).toBe(403);
  expect((await handler({ routeKey: "POST /ops", headers, body: "x".repeat(32769) })).statusCode).toBe(400);
  expect(judgeDatabaseReady).not.toHaveBeenCalled();
  expect(judgeDatabaseDesk).not.toHaveBeenCalled();
  expect((await handler({ routeKey: "GET /ready", headers })).statusCode).toBe(200);
  expect((await handler({ routeKey: "POST /ops", headers, body: "{}" })).statusCode).toBe(200);
  const call = vi.mocked(judgeDatabaseDesk).mock.calls[0][0];
  expect(call.headers.get("origin")).toBe("https://judges.example.invalid");
  expect(call.headers.has("x-rescue-bridge-key")).toBe(false);
});

it("sends evaluator requests through the authenticated bridge without forwarding browser headers", async () => {
  const key = randomBytes(32).toString("hex");
  vi.stubEnv("JUDGE_BRIDGE_KEY", key);
  vi.stubEnv("JUDGE_BRIDGE_URL", "https://example123.execute-api.ap-south-1.amazonaws.com");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ messages: [] }));
  vi.stubGlobal("fetch", fetcher);
  const handle = randomBytes(32).toString("base64url");
  const request = new Request("https://judges.example.invalid/api/eval/conversations/" + handle + "/messages", {
    method: "POST", headers: { "content-type": "application/json", "x-rescue-evaluator": "start", cookie: "sample=browser" },
    body: JSON.stringify({ text: "Help" }),
  });
  expect((await forwardJudgeRequest("evaluate", request, handle)).status).toBe(200);
  expect(fetcher.mock.calls[0][0].pathname).toBe("/chat");
  expect(fetcher.mock.calls[0][1].headers).toEqual({
    "content-type": "application/json", "x-rescue-bridge-key": key, "x-rescue-evaluator": handle,
  });
});

it("forwards only judge views and excludes browser credentials from the internal call", async () => {
  const key = randomBytes(32).toString("hex");
  vi.stubEnv("JUDGE_BRIDGE_KEY", key);
  vi.stubEnv("JUDGE_BRIDGE_URL", "https://example123.execute-api.ap-south-1.amazonaws.com");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ publicDemo: true }, {
    headers: { "set-cookie": "ignored=example" },
  }));
  vi.stubGlobal("fetch", fetcher);
  const request = (body: object) => new Request("https://judges.example.invalid/api/ops", {
    method: "POST", headers: { "content-type": "application/json", cookie: "sample=browser" },
    body: JSON.stringify(body),
  });
  expect((await forwardJudgeRequest("ops", request({ command: "takeover" }))).status).toBe(403);
  expect((await forwardJudgeRequest("ops", request({ command: "view", reveal: true }))).status).toBe(403);
  expect(fetcher).not.toHaveBeenCalled();
  const result = await forwardJudgeRequest("ops", request({ command: "view", screen: "overview" }));
  expect(result.status).toBe(200);
  expect(result.headers.has("set-cookie")).toBe(false);
  expect(fetcher.mock.calls[0][1].headers).toEqual({
    "content-type": "application/json", "x-rescue-bridge-key": key,
  });
});

it("limits simulated writes to isolated judge shipments", async () => {
  const post = { method: "POST", body: JSON.stringify({ date: "2026-12-26", slot: "morning" }) };
  const origin = "https://tms.example.invalid/v1/shipments/";
  const reference = "judge-" + randomBytes(16).toString("hex");
  const response = await judgeTransport(origin + reference + "/reattempt", post);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ awb: reference, status: "REATTEMPT_SCHEDULED" });
  expect((await judgeTransport(origin + "DLV58DE101962/reattempt", post)).status).toBe(404);
});

it("retains distinct case credentials across hosted chat switches without forwarding unrelated cookies", async () => {
  const key = randomBytes(32).toString("hex");
  const tokens = [randomBytes(32).toString("base64url"), randomBytes(32).toString("base64url")];
  const cases = ["350a34b9-d2f5-45fb-be80-5f8875fe43ee", "94ba7504-863d-49f8-9bc4-ac40cbc9432a"];
  const suffix = "; Path=/; Max-Age=3600; SameSite=Strict; HttpOnly; Secure";
  const cookies = cases.map((id, i) => "__Host-rf-case-" + id + "=" + tokens[i]);
  const fetcher = vi.fn().mockImplementation(() => Response.json({}, {
    headers: cookies.map((value) => ["set-cookie", value + suffix]),
  }));
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("JUDGE_BRIDGE_KEY", key);
  vi.stubEnv("JUDGE_BRIDGE_URL", "https://example123.execute-api.ap-south-1.amazonaws.com");
  const request = new Request("https://judges.example.invalid/api/ops", {
    method: "POST", headers: { "content-type": "application/json", cookie: [...cookies, "unrelated=hidden"].join("; ") },
    body: JSON.stringify({ command: "view" }),
  });
  await forwardJudgeRequest("ops", request.clone());
  expect(fetcher.mock.calls[0][1].headers["x-rescue-case-sessions"]).toBe(tokens.join(","));
  expect(fetcher.mock.calls[0][1].headers.cookie).toBeUndefined();
  expect((await forwardJudgeRequest("chat", request)).headers.getSetCookie()).toEqual(cookies.map((value) => value + suffix));
});
