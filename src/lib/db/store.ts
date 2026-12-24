import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { getFeature, getFoundation } from "../config/server";
import { type Budget, Tms } from "../tms/client";
import { Fault, type Ndr, checked, id } from "../tms/schemas";
import { z } from "zod";

import { databaseOptions, hostedDemo, hostedDemoWorker, logEvent, runtimeConfig, workstationSimulation, workstationFixtureKey } from "../config/runtime";
import { workstationTransport } from "../tms/synthetic";
const shared = globalThis as typeof globalThis & { rescuePool?: Pool };
export function openDatabase() {
  if (shared.rescuePool) return shared.rescuePool;
  const options =
    process.env.NODE_ENV === "production"
      ? runtimeConfig(process.env).database
      : databaseOptions(getFeature("db").DATABASE_URL, process.env, false);
  const pool = new Pool(options);
  pool.on("error", () => logEvent("pool_disconnected", undefined, "database"));
  shared.rescuePool = pool;
  return pool;
}
export async function transaction<T>(
  pool: Pool,
  work: (db: PoolClient) => Promise<T>,
) {
  const db = await pool.connect().catch((cause) => {
    throw new Fault("storage", undefined, { cause });
  });
  try {
    await db.query("BEGIN");
    const value = await work(db);
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    if (error instanceof Fault) throw error;
    throw new Fault(
      (error as { code?: string })?.code === "23505" ? "conflict" : "storage",
      undefined,
      { cause: error },
    );
  } finally {
    db.release();
  }
}

export class SharedBudget implements Budget {
  constructor(
    private pool: Pool,
    private rpm = 24,
  ) {
    if (!Number.isInteger(rpm) || rpm < 1 || rpm >= 30)
      throw new Fault("invalid");
  }
  async reserve(hash: string, feed = false) {
    return transaction(this.pool, async (db) => {
      await db.query(
        "INSERT INTO rescue.rate_limits(credential_hash) VALUES($1) ON CONFLICT DO NOTHING",
        [hash],
      );
      const row = await db.query(
        "SELECT available FROM rescue.rate_limits WHERE credential_hash=$1 FOR UPDATE",
        [hash],
      );
      const result = await db.query(
        feed
          ? "SELECT ceil(extract(epoch FROM (greatest(available,feed_available)-clock_timestamp()))*1000)::bigint AS wait FROM rescue.rate_limits WHERE credential_hash=$1"
          : "SELECT ceil(extract(epoch FROM (available-clock_timestamp()))*1000)::bigint AS wait FROM rescue.rate_limits WHERE credential_hash=$1",
        [hash],
      );
      if (!row.rowCount) throw new Fault("storage");
      const wait = Number(result.rows[0].wait);
      if (wait > 0) return wait;
      await db.query(
        feed
          ? "UPDATE rescue.rate_limits SET available=clock_timestamp()+$2*interval '1 millisecond',feed_available=clock_timestamp()+$2*interval '2 milliseconds' WHERE credential_hash=$1"
          : "UPDATE rescue.rate_limits SET available=clock_timestamp()+$2*interval '1 millisecond' WHERE credential_hash=$1",
        [hash, Math.ceil(60000 / this.rpm)],
      );
      return 0;
    });
  }
  async pause(hash: string, ms: number) {
    await transaction(this.pool, (db) =>
      db.query(
        "INSERT INTO rescue.rate_limits(credential_hash,available) VALUES($1,clock_timestamp()+$2*interval '1 millisecond') ON CONFLICT(credential_hash) DO UPDATE SET available=greatest(rescue.rate_limits.available,excluded.available)",
        [hash, ms],
      ),
    );
  }
}

export async function event(
  db: PoolClient,
  tenant: string,
  shipment: string,
  kind: string,
  key: string,
  correlation?: string,
) {
  await db.query(
    `INSERT INTO rescue.shipment_events(tenant_id,shipment_id,event_key,kind,source,correlation)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
    [
      tenant,
      shipment,
      key,
      kind,
      key.startsWith("conversation:")
        ? "conversation"
        : correlation
          ? "executor"
          : "sync",
      correlation,
    ],
  );
}
export async function connectTenant(pool: Pool) {
  const { TMS_API_KEY } = getFeature("tms");
  const demoReader = hostedDemo(process.env);
  const demo = demoReader || hostedDemoWorker(process.env);
  if (demo) runtimeConfig(process.env);
  const simulation = workstationSimulation(process.env) || demo;
  if (TMS_API_KEY === workstationFixtureKey && !simulation) throw new Fault("invalid");
  if (simulation && (await pool.query(
    `SELECT 1 FROM rescue.shipments JOIN rescue.tenants ON tenant_id=tenants.id
     WHERE credential_hash<>$1 LIMIT 1`,
    [createHash("sha256").update(TMS_API_KEY).digest("hex")],
  )).rowCount) throw new Fault("invalid");
  const config = getFoundation();
  if (!config.success) throw new Fault("invalid");
  const tms = simulation
    ? new Tms(TMS_API_KEY, { reserve: async () => 0, pause: async () => {} }, workstationTransport)
    : new Tms(TMS_API_KEY, new SharedBudget(pool));
  const secret = getFeature("security").APP_ENCRYPTION_KEY;
  if (demoReader) return Store.bindDemoReader(pool, tms, secret, config.data.POLL_INTERVAL_SECONDS);
  return Store.bind(pool, tms, secret, config.data.POLL_INTERVAL_SECONDS);
}
export class Store {
  #secret: Buffer;
  private constructor(
    readonly pool: Pool,
    readonly tms: Tms,
    readonly tenant: string,
    secret: string,
    readonly interval: number,
  ) {
    this.#secret = createHmac("sha256", secret).update(tenant).digest();
  }
  static async bind(pool: Pool, tms: Tms, secret: string, interval = 300) {
    if (secret.length < 32) throw new Fault("invalid");
    const result = await transaction(pool, (db) =>
      db.query(
        "INSERT INTO rescue.tenants(credential_hash) VALUES($1) ON CONFLICT(credential_hash) DO UPDATE SET credential_hash=excluded.credential_hash RETURNING id",
        [tms.hash],
      ),
    );
    return new Store(pool, tms, result.rows[0].id, secret, interval);
  }
  static async bindDemoReader(pool: Pool, tms: Tms, secret: string, interval: number) {
    const { rows } = await pool.query(
      `SELECT id FROM rescue.tenants
       WHERE credential_hash=$1 AND current_database()='rf_judge' AND current_user='rf_judge_reader'
       AND NOT EXISTS(SELECT FROM rescue.tenants WHERE credential_hash<>$1)`,
      [tms.hash],
    );
    if (rows.length !== 1) throw new Fault("auth");
    return new Store(pool, tms, rows[0].id, secret, interval);
  }
  static async bindJudgeSessions(pool: Pool, tms: Tms, secret: string, scopedTransport = tms) {
    const { rows } = await pool.query(
      `SELECT id FROM rescue.tenants
       WHERE credential_hash=$1 AND current_database()='rf_judge' AND current_user='rf_judge_chat'
       AND NOT EXISTS(SELECT FROM rescue.tenants WHERE credential_hash<>$1)`,
      [tms.hash],
    );
    if (rows.length !== 1 || secret.length < 32) throw new Fault("auth");
    return new Store(pool, scopedTransport, rows[0].id, secret, 300);
  }
  // Recover a server-only transport using a scoped opaque evaluator handle.
  static async evaluator(pool: Pool, handle: string, secret: string) {
    const { createHash } = await import("node:crypto");
    const ref = createHash("sha256")
      .update(checked(z.string().regex(/^[\w-]{43}$/), handle))
      .digest("hex");
    if (secret.length < 32) throw new Fault("invalid");
    return transaction(pool, async (db) => {
      const row = (
        await db.query(
          `SELECT e.*,t.credential_hash FROM rescue.evaluator_credentials e
        JOIN rescue.tenants t ON t.id=e.tenant_id WHERE e.digest=$1 AND e.expires>clock_timestamp() FOR SHARE`,
          [ref],
        )
      ).rows[0];
      if (!row) throw new Fault("invalid");
      const context = "eval:" + row.conversation_id + ":" + ref;
      const key = checked(
        z.string(),
        Store.decrypt(
          createHmac("sha256", secret).update(row.tenant_id).digest(),
          row.ciphertext,
          context,
        ),
      );
      const client = new Tms(key, new SharedBudget(pool));
      if (client.hash !== row.credential_hash) throw new Fault("invalid");
      return {
        store: new Store(pool, client, row.tenant_id, secret, 300),
        conversationId: row.conversation_id as string,
      };
    });
  }
  digest(text: string) {
    return createHmac("sha256", this.#secret).update(text).digest("hex");
  }
  protect(json: string, confirmation: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.#secret, nonce);
    cipher.setAAD(Buffer.from(confirmation));
    return Buffer.concat([
      nonce,
      cipher.update(json, "utf8"),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
  }
  recover(data: Buffer, confirmation: string): unknown {
    return Store.decrypt(this.#secret, data, confirmation);
  }
  private static decrypt(
    secret: Buffer,
    data: Buffer,
    confirmation: string,
  ): unknown {
    try {
      const cipher = createDecipheriv(
        "aes-256-gcm",
        secret,
        data.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(confirmation));
      cipher.setAuthTag(data.subarray(-16));
      return JSON.parse(
        Buffer.concat([
          cipher.update(data.subarray(12, -16)),
          cipher.final(),
        ]).toString(),
      );
    } catch {
      throw new Fault("storage");
    }
  }
  async save(db: PoolClient, item: Ndr, status: "open" | "closed") {
    const contact = item.customer
      ? this.digest("phone:" + item.customer.phone.slice(-10))
      : null;
    const shipment = await db.query(
      `INSERT INTO rescue.shipments(tenant_id,awb,contact) VALUES($1,$2,$3)
 ON CONFLICT(tenant_id,awb) DO UPDATE SET contact=coalesce(rescue.shipments.contact,excluded.contact)
 WHERE excluded.contact IS NULL OR rescue.shipments.contact IS NULL OR rescue.shipments.contact=excluded.contact RETURNING id`,
      [this.tenant, item.awb, contact],
    );
    if (!shipment.rowCount) throw new Fault("conflict");
    const sid = shipment.rows[0].id;
    // An earlier STOP may have arrived before a contact was available.
    if (contact)
      await db.query(
        `INSERT INTO rescue.opt_outs(tenant_id,contact,synced)
 SELECT tenant_id,$2,synced FROM rescue.opt_outs WHERE tenant_id=$1 AND contact=$3
 ON CONFLICT DO NOTHING`,
        [this.tenant, contact, "shipment:" + sid],
      );
    const ndr = await db.query(
      `INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,reason,status) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(tenant_id,external_id) DO UPDATE SET synced_at=now(),status=CASE WHEN rescue.ndrs.status='closed' THEN 'closed' ELSE excluded.status END
 WHERE rescue.ndrs.shipment_id=excluded.shipment_id RETURNING id,status`,
      [this.tenant, sid, item.ndr_id, item.reason_code, status],
    );
    if (!ndr.rowCount) throw new Fault("conflict");
    const row = ndr.rows[0];
    if (item.brand || item.attempted_at || item.customer?.preferred_language)
      await db.query(
        `UPDATE rescue.ndrs SET brand=coalesce(brand,$3),
        preferred=coalesce(preferred,$4),attempted_at=coalesce(attempted_at,$5)
        WHERE tenant_id=$1 AND id=$2`,
        [
          this.tenant,
          row.id,
          item.brand,
          item.customer?.preferred_language,
          item.attempted_at,
        ],
      );
    await event(db, this.tenant, sid, "ndr_discovered", row.id);
    await event(db, this.tenant, sid, "ndr_synced", row.id + ":" + row.status);
  }
  async poll(status: "open" | "closed", signal?: AbortSignal, onePage = false) {
    const lease = randomUUID();
    const args = [this.tenant, status, lease];
    const claim = await transaction(this.pool, (db) =>
      db.query(
        `INSERT INTO rescue.sync_checkpoints(tenant_id,status,lease,expires)
 VALUES($1,$2,$3,now()+interval '90 seconds') ON CONFLICT(tenant_id,status) DO UPDATE SET lease=$3,expires=excluded.expires
 WHERE sync_checkpoints.due<=now() AND (sync_checkpoints.lease IS NULL OR sync_checkpoints.expires<=now()) RETURNING page`,
        args,
      ),
    );
    if (!claim.rowCount) return false;
    for await (const page of this.tms.pages(
      status,
      50,
      claim.rows[0].page,
      signal,
    )) {
      await transaction(this.pool, async (db) => {
        const update = await db.query(
          `UPDATE rescue.sync_checkpoints SET page=coalesce($4::int,1),
 lease=CASE WHEN $4 IS NULL OR $6 THEN NULL ELSE lease END,expires=now()+interval '90 seconds',
 due=CASE WHEN $4 IS NULL THEN now()+$5*interval '1 second' ELSE now() END
 WHERE tenant_id=$1 AND status=$2 AND lease=$3`,
          [...args, page.next, this.interval, onePage],
        );
        if (!update.rowCount) throw new Fault("conflict");
        for (const item of page.items) await this.save(db, item, status);
      });
      if (onePage) break;
    }
    return true;
  }
  async webhook(input: unknown) {
    const hint = checked(
      z.object({ type: z.literal("ndr.created"), awb: id, ndr_id: id }),
      input,
    );
    const found = (await this.tms.lookup(hint.awb)).find(
      (item) => item.ndr_id === hint.ndr_id,
    );
    if (!found) throw new Fault("response");
    await transaction(this.pool, (db) => this.save(db, found, "open"));
  }
  async timeline(awb: string) {
    return transaction(
      this.pool,
      async (db) =>
        (
          await db.query(
            `SELECT kind,at,source,correlation FROM rescue.shipment_events e JOIN rescue.shipments s
 ON (s.tenant_id,s.id)=(e.tenant_id,e.shipment_id) WHERE s.tenant_id=$1 AND s.awb=$2 ORDER BY at,e.id`,
            [this.tenant, awb],
          )
        ).rows,
    );
  }
  async suppressed(awb: string) {
    return transaction(this.pool, async (db) => {
      const result = await db.query(
        `SELECT s.contact IS NULL OR o.contact IS NOT NULL AS blocked FROM rescue.shipments s LEFT JOIN rescue.opt_outs o
 ON s.tenant_id=o.tenant_id AND (o.contact=s.contact OR o.contact='shipment:'||s.id::text)
 WHERE s.tenant_id=$1 AND s.awb=$2`,
        [this.tenant, awb],
      );
      return result.rows[0]?.blocked ?? true;
    });
  }
}
