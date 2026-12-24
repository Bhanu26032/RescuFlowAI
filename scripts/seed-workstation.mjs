import { openDatabase, connectTenant, transaction } from "../dist/db/store.js";
import { runtimeConfig, schemaReady, workstationSimulation } from "../dist/config/runtime.js";
import { fixtureAwb, workstationFixtures } from "../dist/tms/synthetic.js";
import { initialize } from "../dist/conversations/records.js";

async function seed() {
  process.env.NODE_ENV = "production";
  runtimeConfig(process.env);
  if (!workstationSimulation(process.env)) throw Error("fixtures disabled");
  const pool = openDatabase();
  try {
    await schemaReady(pool, true);
    const store = await connectTenant(pool);
    const now = new Date();
    const missing = await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(824012)");
      const missing = [];
      for (const [index, [scenario, brand, reason, language]] of workstationFixtures.entries()) {
        const awb = fixtureAwb(scenario);
        await db.query(
          `INSERT INTO rescue.brands(tenant_id,name,actions)
           VALUES($1,$2,ARRAY['reattempt','address','payment-mode','rto']::text[])
           ON CONFLICT DO NOTHING`, [store.tenant, brand],
        );
        const { rows: [existing] } = await db.query(
          `SELECT n.id, EXISTS(SELECT 1 FROM rescue.conversations c
           WHERE c.tenant_id=n.tenant_id AND c.ndr_id=n.id) AS initialized
           FROM rescue.ndrs n WHERE n.tenant_id=$1 AND n.external_id=$2`, [store.tenant, awb],
        );
        if (existing?.initialized) continue;
        if (!existing) await store.save(db, {
          awb, ndr_id: awb, brand, reason_code: reason,
          customer: { phone: String(index).padStart(10, "0"), preferred_language: language },
          attempted_at: now.toISOString(),
        }, "open");
        const { rows: [ndr] } = await db.query(
          "SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2", [store.tenant, awb],
        );
        missing.push(ndr.id);
      }
      return missing;
    });
    for (const id of missing) if (!(await initialize(store, id, now))) throw Error("fixture unavailable");
    console.info(`Workstation fixtures ready. Initialized ${missing.length} conversations.`);
  } finally {
    await pool.end();
  }
}

seed().catch(() => {
  console.error("Fixture initialization refused or unavailable. Use a fresh workstation database and the synthetic fixture key.");
  process.exitCode = 1;
});
