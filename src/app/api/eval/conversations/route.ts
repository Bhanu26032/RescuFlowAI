import { evaluate } from "../../../../lib/ai/evaluator";
import { hostedDemo } from "../../../../lib/config/runtime";
import { forwardJudgeRequest } from "../../../../lib/ops/judge-bridge";
export async function POST(request: Request) {
  if (hostedDemo(process.env) && process.env.ENABLE_EVAL_API === "true") return forwardJudgeRequest("evaluate", request);
  return evaluate(request);
}
