import { timingSafeEqual } from "node:crypto";
import { reply } from "../customer/http";
import { evaluateHosted, probeHostedEvaluator } from "../ai/evaluator";
import { judgeDatabaseDesk, judgeDatabaseReady } from "./judge-database";
import { judgeHandoff, runJudgeChat, startJudgeChat } from "./judge-chat";

type Invocation = {
  routeKey?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  cookies?: string[];
  queryStringParameters?: { after?: string };
  requestContext?: object;
};

export async function handler(event: Invocation) {
  const received = event.headers?.["x-rescue-bridge-key"] ?? "";
  const key = process.env.JUDGE_BRIDGE_KEY ?? "";
  let response: Response;
  if (!/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(received) ||
    !timingSafeEqual(Buffer.from(key), Buffer.from(received))) {
    response = reply({ error: "access_denied" }, 403);
  } else if (event.routeKey === "POST /official-start" && event.requestContext !== undefined) {
    response = reply({ error: "access_denied" }, 403);
  } else if (event.routeKey === "GET /ready") {
    response = await judgeDatabaseReady();
  } else if (event.routeKey === "GET /evaluator-ready") {
    response = event.requestContext === undefined ? await probeHostedEvaluator() : reply({ error: "access_denied" }, 403);
  } else if (event.routeKey === "POST /chat" && event.headers?.["x-rescue-evaluator"] !== undefined) {
    const selector = event.headers["x-rescue-evaluator"];
    response = event.isBase64Encoded || typeof event.body !== "string" || Buffer.byteLength(event.body) > 32768
      ? reply({ error: "invalid" }, 400)
      : await evaluateHosted(new Request(new URL("/api/eval/conversations", process.env.APP_BASE_URL!), {
        method: "POST", headers: { "content-type": "application/json" }, body: event.body,
      }), selector === "start" ? undefined : selector);
  } else if (event.routeKey === "POST /ops" && !event.isBase64Encoded &&
    typeof event.body === "string" && Buffer.byteLength(event.body) <= 32768) {
    const origin = process.env.APP_BASE_URL!;
    response = await judgeDatabaseDesk(new Request(new URL("/api/ops", origin), {
      method: "POST", headers: { origin, "x-rescue-ops": "1", "content-type": "application/json",
        cookie: event.cookies?.join("; ") ?? event.headers?.cookie ?? "",
        "x-rescue-case-sessions": event.headers?.["x-rescue-case-sessions"] ?? "" }, body: event.body,
    }));
  } else if (event.routeKey === "GET /chat" ||
    (["POST /chat", "POST /start", "POST /official-start", "POST /handoff"].includes(event.routeKey ?? "") && !event.isBase64Encoded &&
      typeof event.body === "string" && Buffer.byteLength(event.body) <= 32768)) {
    const origin = process.env.APP_BASE_URL!;
    const url = new URL("/api/customer", origin);
    const after = event.queryStringParameters?.after;
    if (after) url.searchParams.set("after", after);
    const request = new Request(url, {
      method: event.routeKey === "GET /chat" ? "GET" : "POST",
      headers: {
        origin, "x-rescue-chat": "1", "content-type": "application/json",
        cookie: event.cookies?.join("; ") ?? event.headers?.cookie ?? "",
        ...(event.routeKey === "POST /start" ? { "x-rescue-case-sessions": event.headers?.["x-rescue-case-sessions"] ?? "" } : {}),
        ...event.headers?.["x-chat-scope"] ? { "x-chat-scope": event.headers["x-chat-scope"] } : {},
      },
      body: event.routeKey === "GET /chat" ? undefined : event.body,
    });
    response = await (event.routeKey === "POST /start" ? startJudgeChat(request)
      : event.routeKey === "POST /official-start" ? startJudgeChat(request, true)
      : event.routeKey === "POST /handoff" ? judgeHandoff(request) : runJudgeChat(request));
  } else {
    response = reply({ error: "invalid" }, 400);
  }
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  delete headers["set-cookie"];
  return { statusCode: response.status, headers, ...(cookies.length ? { cookies } : {}), body: await response.text() };
}
