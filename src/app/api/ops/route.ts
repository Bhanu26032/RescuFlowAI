import { Pool } from "pg";
import { timingSafeEqual } from "node:crypto";
import { Accounts } from "../../../lib/conversations/access";
import { databaseOptions, hostedDemo, hostedDemoWorker, hostedDeskKey, logEvent, workstation, workstationSimulation } from "../../../lib/config/runtime";
import { desk, opsFailure } from "../../../lib/ops/http";
import { reply } from "../../../lib/customer/http";
import { getFoundation } from "../../../lib/config/server";
import { features } from "../../../lib/config/schema";
import { openDatabase, connectTenant, type Store } from "../../../lib/db/store";
import { id } from "../../../lib/tms/schemas";
import { forwardJudgeRequest } from "../../../lib/ops/judge-bridge";
import { judgeDatabaseDesk } from "../../../lib/ops/judge-database";
let reports: Pool | undefined;
let localReports: Pool | undefined;
let tenant: Promise<Store> | undefined;
let pool: ReturnType<typeof openDatabase> | undefined;
let sandboxSession: { expires: number; token: Promise<string> } | undefined;
const proxySessions = new Map<string, { expires: number; token: Promise<string> }>();

function proxyOperator(store: Store, login: string) {
  const now = Date.now();
  for (const [key, session] of proxySessions)
    if (session.expires <= now) proxySessions.delete(key);
  const key = store.tenant + ":" + login;
  const current = proxySessions.get(key);
  if (current) return current.token;
  const token = new Accounts(store).issueProxyOperator(login).catch((error: unknown) => {
    proxySessions.delete(key);
    throw error;
  });
  proxySessions.set(key, { token, expires: now + 10 * 60 * 1000 });
  return token;
}

function localOperator(store: Store) {
  if (!sandboxSession || sandboxSession.expires <= Date.now()) {
    sandboxSession = {
      expires: Date.now() + 50 * 60 * 1000,
      token: new Accounts(store).issueSandboxOperator().catch((error: unknown) => {
        sandboxSession = undefined;
        throw error;
      }),
    };
  }
  return sandboxSession.token;
}
export async function POST(req: Request) {
  try {
    const config = getFoundation();
    if (!config.success) return opsFailure(undefined, "service_configuration");
    const origin = new URL(config.data.APP_BASE_URL).origin;
    if (
      req.headers.get("origin") !== origin ||
      req.headers.get("x-rescue-ops") !== "1"
    )
      return reply({ error: "origin_denied" }, 403);
    if (hostedDemo(process.env)) {
      if (process.env.JUDGE_BRIDGE_URL || process.env.JUDGE_BRIDGE_KEY) return forwardJudgeRequest("ops", req);
      return judgeDatabaseDesk(req);
    }
    if (hostedDemoWorker(process.env)) return reply({ error: "access_denied" }, 403);
    let proxyLogin: string | undefined;
    if (process.env.RF_RUNTIME === "hosted") {
      let key: string;
      try {
        key = hostedDeskKey(process.env)!;
      } catch {
        return opsFailure(undefined, "desk_proxy_configuration");
      }
      const proof = req.headers.get("x-rescue-proxy-key") ?? "";
      const login = req.headers.get("x-rescue-operator") ?? "";
      if (
        !origin.startsWith("https://") ||
        !/^[0-9a-f]{64}$/.test(proof) ||
        !timingSafeEqual(Buffer.from(key), Buffer.from(proof)) ||
        !/^[a-z0-9._-]{3,64}$/.test(login)
      )
        return reply({ error: "access_denied" }, 403);
      proxyLogin = login;
    }
    if (!process.env.DATABASE_URL?.trim())
      return opsFailure(undefined, "database_url_missing");
    const database = features.db.safeParse(process.env);
    if (!database.success)
      return opsFailure(undefined, "database_configuration");
    if (!features.tms.safeParse(process.env).success)
      return opsFailure(undefined, "tms_configuration");
    if (!features.security.safeParse(process.env).success)
      return opsFailure(undefined, "security_configuration");
    const sandbox = config.data.ENABLE_SANDBOX_DESK;
    const desktop = workstation(process.env);
    let localReportingUrl: string | undefined;
    if (sandbox) {
      const app = new URL(origin);
      const db = new URL(database.data.DATABASE_URL);
      if (
        (!desktop && (process.env.NODE_ENV !== "development" || !!process.env.RF_RUNTIME)) ||
        app.protocol !== "http:" ||
        !["localhost", "127.0.0.1"].includes(app.hostname) ||
        req.headers.get("host") !== app.host ||
        !["localhost", "127.0.0.1"].includes(db.hostname) ||
        db.pathname !== "/rf_app" ||
        db.search ||
        db.hash
      )
        return reply({ error: "sandbox_loopback_required" }, 403);
      if (db.hostname === "127.0.0.1" && db.port === "55472" && db.username === "rf_app") {
        db.pathname = "/rf_eval";
        localReportingUrl = db.href;
      }
    }
    try {
      pool ??= openDatabase();
    } catch {
      return opsFailure(undefined, "service_configuration");
    }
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
    if (localReportingUrl && !localReports) {
      localReports = new Pool({ ...databaseOptions(localReportingUrl, process.env, desktop), max: 2 });
      localReports.on("error", () => logEvent("report_pool_disconnected", undefined, "web"));
    }
    const verifiedPilot = desktop && sandbox &&
      process.env.OPS_WORKSTATION_COHORT_TENANT === store.tms.hash;
    const pilotThrough = verifiedPilot ? process.env.OPS_WORKSTATION_PILOT_THROUGH : undefined;
    const checkIds = verifiedPilot ? process.env.OPS_WORKSTATION_CHECK_IDS : process.env.OPS_SANDBOX_CHECK_IDS;
    const sandboxChecks = sandbox || proxyLogin
      ? [...new Set((checkIds ?? "").split(",").filter(Boolean))]
      : [];
    if (sandboxChecks.length > 100 || sandboxChecks.some((value) => !id.safeParse(value).success))
      return opsFailure(undefined, "service_configuration");
    if (verifiedPilot && (!sandboxChecks.length || !pilotThrough ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(pilotThrough) ||
      !Number.isFinite(Date.parse(pilotThrough)))) return opsFailure(undefined, "service_configuration");
    const mappedLogin = proxyLogin;
    return desk(
      req,
      store,
      origin,
      workstationSimulation(process.env),
      authorized && reports ? { pool: reports }
        : localReportingUrl && localReports ? { pool: localReports, localView: true }
        : undefined,
      sandbox ? () => localOperator(store) : undefined,
      sandboxChecks,
      mappedLogin ? () => proxyOperator(store, mappedLogin) : undefined,
      pilotThrough,
    );
  } catch (e) {
    return opsFailure(e);
  }
}
