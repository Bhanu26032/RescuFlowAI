import { hostedDemo } from "../../../lib/config/runtime";
import { forwardJudgeRequest } from "../../../lib/ops/judge-bridge";
import { reply } from "../../../lib/customer/http";

export async function POST(req: Request) {
  if (!hostedDemo(process.env) || !process.env.JUDGE_BRIDGE_URL) return reply({}, 404);
  if (req.headers.get("origin") !== process.env.APP_BASE_URL || req.headers.get("x-rescue-chat") !== "1")
    return reply({}, 403);
  return forwardJudgeRequest(req.headers.get("x-judge-mode") === "handoff" ? "handoff" : "start", req);
}
