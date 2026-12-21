import { evaluate } from "../../../../../../lib/ai/evaluator";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return evaluate(request, (await context.params).id);
}
