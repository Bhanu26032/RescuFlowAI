import { customer, reply } from "../../../lib/customer/http";
import { Agent } from "../../../lib/ai/agent";
import { configured } from "../../../lib/ai/provider";
import { getFoundation } from "../../../lib/config/server";
import { hostedDemo, hostedDemoWorker, workstationSimulation } from "../../../lib/config/runtime";
import { openDatabase, connectTenant, type Store } from "../../../lib/db/store";
import { forwardJudgeRequest } from "../../../lib/ops/judge-bridge";
let tenant: Promise<Store> | undefined;
let pool: ReturnType<typeof openDatabase> | undefined;
async function handle(req: Request) {
  if (hostedDemo(process.env)) {
    if (!process.env.JUDGE_BRIDGE_URL) return reply({}, 404);
    if (req.headers.get("x-rescue-chat") !== "1" ||
      (req.method === "POST" && req.headers.get("origin") !== process.env.APP_BASE_URL)) return reply({}, 403);
    return forwardJudgeRequest("chat", req);
  }
  if (hostedDemoWorker(process.env)) return reply({}, 404);
  if (
    !/(?:^|;\s*)(?:__Host-rf|rf-local)=/.test(
      req.headers.get("cookie") ?? "",
    ) &&
    req.method === "GET"
  )
    return reply({}, 401);
  try {
    const config = getFoundation();
    if (!config.success) return reply({}, 503);
    pool ??= openDatabase();
    tenant ??= connectTenant(pool).catch((e) => {
      tenant = undefined;
      throw e;
    });
    return customer(
      req,
      new Agent(await tenant, configured()),
      new URL(config.data.APP_BASE_URL).origin,
      workstationSimulation(process.env),
    );
  } catch {
    return reply({}, 503);
  }
}
export { handle as GET, handle as POST };
