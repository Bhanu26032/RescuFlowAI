import "server-only";
import { read, reply } from "../customer/http";
import { Fault } from "../tms/schemas";

export async function forwardJudgeRequest(path: "ops" | "ready" | "start" | "chat" | "handoff" | "evaluate", request?: Request, evaluatorHandle?: string) {
  const endpoint = process.env.JUDGE_BRIDGE_URL;
  const key = process.env.JUDGE_BRIDGE_KEY;
  if (!endpoint || !/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com\/?$/.test(endpoint) ||
    !key || !/^[a-f0-9]{64}$/.test(key)) return reply({ error: "service_configuration" }, 503);
  let body: string | undefined;
  const chat = path === "chat" || path === "handoff";
  const headers: Record<string, string> = { "x-rescue-bridge-key": key };
  if (path === "evaluate") {
    if (evaluatorHandle !== undefined && !/^[\w-]{43}$/.test(evaluatorHandle)) return reply({ error: "invalid" }, 400);
    headers["x-rescue-evaluator"] = evaluatorHandle ?? "start";
  }
  if (path !== "ready" && path !== "evaluate" && request) {
    const browserCookies = request.headers.get("cookie") ?? "";
    const cookie = browserCookies.match(/(?:^|;\s*)(__Host-rf=[\w-]{43})(?:;|$)/)?.[1];
    const scope = request.headers.get("x-chat-scope");
    if (cookie) headers.cookie = cookie;
    if (path === "ops" || path === "start") {
      const sessions = browserCookies.split(/;\s*/).flatMap((item) => {
        const token = item.match(/^__Host-rf-case-[a-f0-9-]{36}=([\w-]{43})$/)?.[1];
        return token ? [token] : [];
      });
      if (sessions.length) headers["x-rescue-case-sessions"] = [...new Set(sessions)].slice(0, 100).join(",");
    }
    if (chat && scope && /^[a-z0-9_-]{43,64}$/i.test(scope)) headers["x-chat-scope"] = scope;
  }
  if (path === "ops" || path === "start" || request?.method === "POST") {
    if (!request) return reply({ error: "invalid" }, 400);
    try {
      const args = await read(request);
      if (path === "ops" && (args?.command !== "view" || args.reveal === true)) return reply({ error: "access_denied" }, 403);
      body = JSON.stringify(args);
      headers["content-type"] = "application/json";
    } catch (error) {
      return reply({ error: "invalid" }, error instanceof Fault ? error.status ?? 400 : 400);
    }
  }
  try {
    const url = new URL(path === "evaluate" ? "chat" : path, endpoint);
    const after = chat && request ? new URL(request.url).searchParams.get("after") : undefined;
    if (after && /^\d{1,10}$/.test(after)) url.searchParams.set("after", after);
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers,
      body, signal: AbortSignal.timeout(path === "evaluate" ? 14000 : 12000), cache: "no-store", redirect: "error",
    });
    if (response.status >= 500 && path !== "evaluate") return reply({ error: "operations_unavailable" }, 503);
    const result = reply(await response.json(), response.status);
    if (path === "chat" || path === "start") {
      for (const cookie of response.headers.getSetCookie()) {
        if (/^__Host-rf(?:-case-[a-f0-9-]{36})?=[\w-]{43}; Path=\/; Max-Age=3600; SameSite=Strict; HttpOnly; Secure$/.test(cookie))
          result.headers.append("set-cookie", cookie);
      }
    }
    return result;
  } catch {
    return reply({ error: "operations_unavailable" }, 503);
  }
}
