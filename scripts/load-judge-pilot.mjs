import { readFileSync } from "node:fs";
import { z } from "zod";
import { hostedDemoWorker, runtimeConfig, schemaReady } from "../dist/config/runtime.js";
import { connectTenant, openDatabase, transaction } from "../dist/db/store.js";
import { initialize } from "../dist/conversations/records.js";
import { reason } from "../dist/tms/schemas.js";

const projection = z.array(z.strictObject({
  event: z.uuid(),
  shipment: z.string().regex(/^pilot-\d{4}$/),
  brand: z.string().min(1).max(100),
  reason,
  language: z.enum(["en", "hi", "hinglish", "ta"]).nullable(),
})).length(2000);

async function load() {
  if (!hostedDemoWorker(process.env) || process.argv.length !== 3) throw Error("import configuration");
  process.env.NODE_ENV = "production";
  runtimeConfig(process.env);
  const records = projection.parse(JSON.parse(readFileSync(process.argv[2], "utf8")));
  if (new Set(records.map((row) => row.event)).size !== records.length ||
    new Set(records.map((row) => row.shipment)).size !== records.length)
    throw Error("duplicates");

  const pool = openDatabase();
  try {
    await schemaReady(pool);
    const store = await connectTenant(pool);
    const newIds = await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(824013)");
      const existing = await db.query(`SELECT n.external_id AS event, s.awb AS shipment,
        n.brand,n.reason,n.preferred AS language FROM rescue.ndrs n
        JOIN rescue.shipments s ON (s.tenant_id,s.id)=(n.tenant_id,n.shipment_id)
        WHERE n.tenant_id=$1`, [store.tenant]);
      if (existing.rows.length) {
        const index = new Map(existing.rows.map((row) => [row.event, row]));
        if (existing.rows.length !== records.length || records.some((row) => {
          const saved = index.get(row.event);
          return !saved || saved.shipment !== row.shipment || saved.brand !== row.brand ||
            saved.reason !== row.reason || saved.language !== row.language;
        })) throw Error("published pilot differs");
      } else {
        const imported = records.map((row) => ({
          ...row, contact: store.digest("pilot-alias:" + row.shipment),
        }));
        await db.query(`WITH input AS (
          SELECT * FROM jsonb_to_recordset($2::jsonb)
            AS row(event text,shipment text,brand text,reason text,language text,contact text)
        ), shipments AS (
          INSERT INTO rescue.shipments(tenant_id,awb,contact)
            SELECT $1,shipment,contact FROM input RETURNING id,awb
        ) INSERT INTO rescue.ndrs(tenant_id,shipment_id,external_id,brand,reason,preferred,status)
          SELECT $1,s.id,i.event,i.brand,i.reason,i.language,'open'
          FROM input i JOIN shipments s ON s.awb=i.shipment`, [store.tenant, JSON.stringify(imported)]);
      }
      const { rows } = await db.query(`SELECT n.id FROM rescue.ndrs n
        WHERE tenant_id=$1 AND NOT EXISTS (SELECT FROM rescue.conversations c
        WHERE (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id))`, [store.tenant]);
      return rows.map(({ id }) => id);
    });
    for (let offset = 0; offset < newIds.length; offset += 8) {
      const initialized = await Promise.allSettled(newIds.slice(offset, offset + 8)
        .map((id) => initialize(store, id, new Date(), false)));
      if (initialized.some((result) => result.status !== "fulfilled" || !result.value))
        throw Error("conversation initialization refused");
    }
    const { rows: [counts] } = await pool.query(`SELECT count(*)::int ndrs,
      count(DISTINCT n.shipment_id)::int shipments, count(c.id)::int conversations
      FROM rescue.ndrs n LEFT JOIN rescue.conversations c
      ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id) WHERE n.tenant_id=$1`, [store.tenant]);
    if (Object.values(counts).some((count) => count !== records.length)) throw Error("migration count differs");
    console.info(JSON.stringify(counts));
  } finally {
    await pool.end();
  }
}

load().catch(() => {
  console.error("Pilot import refused or incomplete. Check the dedicated worker database, migration history, and private export.");
  process.exitCode = 1;
});
