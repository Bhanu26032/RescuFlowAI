import { randomUUID } from "node:crypto";
import { hostedDemo } from "../../../../lib/config/runtime";
import { forwardJudgeRequest } from "../../../../lib/ops/judge-bridge";
import { reply } from "../../../../lib/customer/http";

export async function GET(req: Request, context: { params: Promise<{ record: string }> }) {
  if (!hostedDemo(process.env) || !process.env.JUDGE_BRIDGE_URL) return reply({}, 404);
  const site = req.headers.get("sec-fetch-site");
  if ((site !== "same-origin" && site !== "none") || req.headers.get("sec-fetch-mode") !== "navigate" ||
    [req.headers.get("purpose"), req.headers.get("sec-purpose")].some((value) => value?.includes("prefetch")))
    return reply({}, 403);
  const { record } = await context.params;
  const response = await forwardJudgeRequest("start", new Request(req.url, {
    method: "POST", headers: { "content-type": "application/json", cookie: req.headers.get("cookie") ?? "" },
    body: JSON.stringify({ record, request: randomUUID() }),
  }));
  if (!response.ok) return response;
  const { link } = await response.json();
  if (typeof link !== "string" || !/^\/chat(?:#[\w-]{43})?$/.test(link)) return reply({}, 503);
  const headers = new Headers({
    Location: link, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
  });
  for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
}
