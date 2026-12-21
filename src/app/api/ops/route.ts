import { desk } from "../../../lib/ops/http";
import { reply } from "../../../lib/customer/http";
import { getFoundation } from "../../../lib/config/server";
import { openDatabase, connectTenant, type Store } from "../../../lib/db/store";
let tenant: Promise<Store> | undefined;
let pool: ReturnType<typeof openDatabase> | undefined;
export async function POST(req: Request) {
  try {
    const config = getFoundation();
    if (!config.success) return reply({}, 503);
    const origin = new URL(config.data.APP_BASE_URL).origin;
    if (
      req.headers.get("origin") !== origin ||
      req.headers.get("x-rescue-ops") !== "1"
    )
      return reply({}, 403);
    pool ??= openDatabase();
    tenant ??= connectTenant(pool).catch((e) => {
      tenant = undefined;
      throw e;
    });
    return desk(req, await tenant, origin);
  } catch {
    return reply({}, 503);
  }
}
