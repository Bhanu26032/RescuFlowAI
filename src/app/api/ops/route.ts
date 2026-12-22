import { Pool } from "pg";
import { databaseOptions, logEvent } from "../../../lib/config/runtime";
import { desk } from "../../../lib/ops/http";
import { reply } from "../../../lib/customer/http";
import { getFoundation } from "../../../lib/config/server";
import { openDatabase, connectTenant, type Store } from "../../../lib/db/store";
let reports: Pool | undefined;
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
    const store = await tenant;
    const authorized =
      process.env.EVALUATION_TENANT_ID === store.tenant &&
      process.env.EVALUATION_DATABASE_URL;
    if (authorized && !reports) {
      reports = new Pool({
        ...databaseOptions(
          authorized,
          process.env,
          process.env.NODE_ENV === "production",
        ),
        max: 2,
      });
      reports.on("error", () =>
        logEvent("report_pool_disconnected", undefined, "web"),
      );
    }
    return desk(req, store, origin, false, authorized ? reports : undefined);
  } catch {
    return reply({}, 503);
  }
}
