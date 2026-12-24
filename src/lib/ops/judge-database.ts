import "server-only";
import { Pool } from "pg";
import { classify } from "../ai/local";
import { databaseOptions, hostedDemo, runtimeConfig, schemaReady, workerReady } from "../config/runtime";
import { connectTenant, openDatabase, type Store } from "../db/store";
import { reply } from "../customer/http";
import { desk, opsFailure } from "./http";
import { judgeShipmentUpdate } from "./judge-chat";

let store: Promise<Store> | undefined;
let reports: Pool | undefined;

export async function judgeDatabaseDesk(request: Request) {
  try {
    if (!hostedDemo(process.env)) return reply({}, 403);
    const { config } = runtimeConfig(process.env);
    const pool = openDatabase();
    store ??= connectTenant(pool).catch((error) => { store = undefined; throw error; });
    const tenant = await store;
    const reportUrl = process.env.EVALUATION_DATABASE_URL;
    if (!reportUrl || process.env.EVALUATION_TENANT_ID !== tenant.tenant) return opsFailure(undefined, "service_configuration");
    if (!reports) {
      reports = new Pool({ ...databaseOptions(reportUrl, process.env, true), max: 1 });
      reports.on("error", () => {});
    }
    const { rows } = await tenant.pool.query(`SELECT external_id FROM rescue.ndrs
      WHERE tenant_id=$1 AND external_id LIKE 'check-DLV%' ORDER BY external_id LIMIT 101`, [tenant.tenant]);
    if (rows.length > 100 || rows.some(({ external_id }) => !/^check-DLV[A-Z0-9]{6,24}$/.test(external_id)))
      return opsFailure(undefined, "service_configuration");
    const response = await desk(request, tenant, new URL(config.APP_BASE_URL).origin, true,
      { pool: reports, localView: true }, undefined, rows.map(({ external_id }) => external_id), undefined, undefined, true);
    if (!response.ok || !request.headers.get("cookie")) return response;
    const update = await judgeShipmentUpdate(request);
    if (!update) return response;
    const body = await response.json();
    const updatedRows = body.rows?.map((row: { id: string }) => row.id === update.source ? {
      ...row, state: update.state, status: update.status, resolution: update.resolution,
      action: update.action, execution: update.execution,
    } : row);
    return reply({ ...body, rows: updatedRows, shipmentSession: update });
  } catch (error) {
    return opsFailure(error);
  }
}

export async function judgeDatabaseReady() {
  try {
    if (!hostedDemo(process.env) || !runtimeConfig(process.env).ai || classify("talk agent") !== "human")
      return reply({ ready: false }, 503);
    const pool = openDatabase();
    await schemaReady(pool);
    return reply({ ready: true, ai: "configured", worker: await workerReady(pool, process.env.TMS_API_KEY!) });
  } catch {
    return reply({ ready: false }, 503);
  }
}
