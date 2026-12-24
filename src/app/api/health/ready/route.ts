import { randomUUID } from "node:crypto";
import {
  runtimeConfig,
  hostedDeskKey,
  hostedDemo,
  schemaReady,
  workstation,
  logEvent,
} from "../../../../lib/config/runtime";
import { openDatabase } from "../../../../lib/db/store";
import { forwardJudgeRequest } from "../../../../lib/ops/judge-bridge";
export const dynamic = "force-dynamic";
export async function GET() {
  if (hostedDemo(process.env) && (process.env.JUDGE_BRIDGE_URL || process.env.JUDGE_BRIDGE_KEY))
    return forwardJudgeRequest("ready");
  const correlation = randomUUID();
  const headers = { "Cache-Control": "no-store", "X-Request-Id": correlation };
  let stage = "configuration";
  try {
    hostedDeskKey(process.env);
    const { ai } = runtimeConfig(process.env);
    stage = "database";
    const pool = openDatabase();
    await pool.query("SELECT 1");
    stage = "migrations";
    await schemaReady(pool, workstation(process.env));
    return Response.json(
      { ready: true, ai: ai ? "configured" : "unavailable" },
      { headers },
    );
  } catch {
    logEvent(stage + "_unavailable", correlation, "web");
    return Response.json({ ready: false }, { status: 503, headers });
  }
}
