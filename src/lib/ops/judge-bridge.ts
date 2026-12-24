import "server-only";
import { read, reply } from "../customer/http";
import { Fault } from "../tms/schemas";

export async function forwardJudgeRequest(path: "ops" | "ready", request?: Request) {
  const endpoint = process.env.JUDGE_BRIDGE_URL;
  const key = process.env.JUDGE_BRIDGE_KEY;
  if (!endpoint || !/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com\/?$/.test(endpoint) ||
    !key || !/^[a-f0-9]{64}$/.test(key)) return reply({ error: "service_configuration" }, 503);
  let body: string | undefined;
  if (path === "ops") {
    if (!request) return reply({ error: "invalid" }, 400);
    try {
      const args = await read(request);
      if (args?.command !== "view" || args.reveal === true) return reply({ error: "access_denied" }, 403);
      body = JSON.stringify(args);
    } catch (error) {
      return reply({ error: "invalid" }, error instanceof Fault ? error.status ?? 400 : 400);
    }
  }
  try {
    const response = await fetch(new URL(path, endpoint), {
      method: body ? "POST" : "GET",
      headers: { "x-rescue-bridge-key": key, ...(body ? { "content-type": "application/json" } : {}) },
      body, signal: AbortSignal.timeout(12000), cache: "no-store", redirect: "error",
    });
    if (response.status >= 500) return reply({ error: "operations_unavailable" }, 503);
    return reply(await response.json(), response.status);
  } catch {
    return reply({ error: "operations_unavailable" }, 503);
  }
}
