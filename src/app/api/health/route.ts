import { getFoundation } from "../../../lib/config/server";

export const dynamic = "force-dynamic";
export function GET() {
  const ready = getFoundation().success;
  return Response.json({ application: ready ? "ok" : "unavailable" }, {
    status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
}
