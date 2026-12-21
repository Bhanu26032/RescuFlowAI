import { evaluate } from "../../../../lib/ai/evaluator";
export async function POST(request: Request) {
  return evaluate(request);
}
