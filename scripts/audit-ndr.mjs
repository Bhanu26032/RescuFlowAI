// Read-only local provenance check. Output contains only aggregate counts.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Client } from "pg";

async function audit() {
  const base = "private/local-rescue-v1/";
  const args = process.argv.slice(2);
  const configure = args.length === 1 && args[0] === "--configure-workstation";
  const awb = args[0] === "--awb" ? args[1] : undefined;
  const evaluation = awb && args[2] === "--evaluation";
  if (!configure && args.length && (!awb || !/^[a-z0-9_.-]{1,128}$/i.test(awb) || args.length !== (evaluation ? 3 : 2)))
    throw Error("invalid arguments");
  const database = new URL(evaluation
    ? parseEnv(readFileSync(base + "eval.env", "utf8")).DATABASE_URL
    : process.env.DATABASE_URL);
  const key = process.env.TMS_API_KEY?.trim();
  if (
    database.hostname !== "127.0.0.1" ||
    database.pathname !== (evaluation ? "/rf_eval" : "/rf_app") ||
    database.search ||
    !key
  ) {
    console.error("Set the local rf_app DATABASE_URL and sandbox TMS_API_KEY.");
    process.exitCode = 1;
    return;
  }
  const fingerprint = createHash("sha256").update(key).digest("hex");
  const db = new Client({
    connectionString: database.href,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
  });
  try {
    await db.connect();
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rowCount } = await db.query(
      "SELECT 1 FROM rescue.tenants WHERE credential_hash=$1",
      [fingerprint],
    );
    if (!rowCount) throw new Error("sandbox tenant not ingested");
    if (awb) {
      const { rows } = await db.query(
        `SELECT a.kind,a.state,a.attempts,a.error_code,a.updated_at,
          EXISTS(SELECT 1 FROM rescue.opt_outs o WHERE o.tenant_id=t.id
            AND o.contact IN (h.contact,'shipment:'||h.id::text)) AS locally_opted_out,
          (SELECT count(*)::int FROM rescue.shipment_events e
           WHERE (e.tenant_id,e.shipment_id,e.correlation)=(a.tenant_id,a.shipment_id,a.id)
           AND e.kind='reconciliation_attempted') AS evidence_checks
         FROM rescue.tenants t JOIN rescue.shipments h ON h.tenant_id=t.id
         JOIN rescue.action_ledger a ON (a.tenant_id,a.shipment_id)=(h.tenant_id,h.id)
         WHERE t.credential_hash=$1 AND h.awb=$2 ORDER BY a.created_at`,
        [fingerprint, awb],
      );
      console.table(rows);
      if (!rows.length) console.info("No action ledger rows for that shipment in the selected database.");
      return;
    }
    const pilot = readFileSync("pilot/ndr_events.jsonl", "utf8")
      .split(/\r?\n/)
      .filter((row) => row.trim())
      .map((row) => {
        const { ndr_id, awb, reason_code, attempted_at, brand, customer } = JSON.parse(row);
        return { ndr_id, awb, reason_code, attempted_at, brand, preferred: customer?.preferred_language ?? null };
      });
    const lab = readdirSync(base)
      .filter((name) => /^9d-.+\.json$/.test(name))
      .map((name) => JSON.parse(readFileSync(base + name, "utf8")).item?.ndr_id)
      .filter((id) => typeof id === "string");
    const pilotIds = new Set(pilot.map((event) => event.ndr_id));
    const labIds = new Set(lab);
    const { rows } = await db.query(
      `WITH pilot_events AS (
        SELECT * FROM jsonb_to_recordset($4::jsonb) AS p(awb text, reason_code text, attempted_at timestamptz)
      ), pilot_signatures AS (
        SELECT awb, reason_code, attempted_at FROM pilot_events
        GROUP BY awb, reason_code, attempted_at HAVING count(*)=1
      ), pilot_shipments AS (
        SELECT DISTINCT awb FROM pilot_events
      ), stored AS (
        SELECT n.shipment_id, n.status, n.external_id, h.awb, n.reason, n.attempted_at,
          count(*) OVER (PARTITION BY h.awb,n.reason,n.attempted_at) AS stored_signature_count,
          c.id conversation_id, c.outreach_at,
          c.replied_at, c.resolved_at,
          h.contact IS NULL OR EXISTS(
            SELECT 1 FROM rescue.opt_outs o WHERE o.tenant_id=t.id
            AND o.contact IN (h.contact,'shipment:'||h.id::text)
          ) suppressed
        FROM rescue.tenants t JOIN rescue.ndrs n ON n.tenant_id=t.id
        JOIN rescue.shipments h ON (h.tenant_id,h.id)=(n.tenant_id,n.shipment_id)
        LEFT JOIN rescue.conversations c ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id)
        WHERE t.credential_hash=$1
      ), cases AS (
        SELECT s.*,
          CASE WHEN s.external_id=ANY($3::text[]) THEN 'recorded_sandbox_checks'
            WHEN s.external_id=ANY($2::text[]) THEN 'pilot_pack'
            WHEN p.awb IS NOT NULL AND s.stored_signature_count=1 THEN 'pilot_attributes_match'
            WHEN h.awb IS NOT NULL THEN 'pilot_awb_only'
            ELSE 'unclassified' END origin
        FROM stored s LEFT JOIN pilot_signatures p
          ON (p.awb,p.reason_code,p.attempted_at)=(s.awb,s.reason,s.attempted_at)
        LEFT JOIN pilot_shipments h ON s.awb=h.awb
      )
      SELECT CASE WHEN GROUPING(origin)=1 THEN 'total' ELSE origin END origin,
        count(*)::int ndr_events, count(DISTINCT shipment_id)::int unique_shipments,
        count(*) FILTER(WHERE outreach_at IS NOT NULL)::int ndrs_with_initial_message,
        count(DISTINCT shipment_id) FILTER(WHERE outreach_at IS NOT NULL)::int outreach_shipments,
        count(DISTINCT shipment_id) FILTER(WHERE replied_at IS NOT NULL)::int contacted_shipments,
        count(DISTINCT shipment_id) FILTER(WHERE resolved_at IS NOT NULL)::int resolved_shipments,
        count(*) FILTER(WHERE outreach_at IS NULL AND suppressed)::int without_message_suppressed,
        count(*) FILTER(WHERE outreach_at IS NULL AND NOT suppressed AND status='closed')::int without_message_closed,
        count(*) FILTER(WHERE outreach_at IS NULL AND NOT suppressed AND status='open' AND conversation_id IS NULL)::int without_message_uninitialized,
        count(*) FILTER(WHERE outreach_at IS NULL AND NOT suppressed AND status='open' AND conversation_id IS NOT NULL)::int without_message_initialized
      FROM cases GROUP BY GROUPING SETS ((origin), ()) ORDER BY origin`,
      [fingerprint, [...pilotIds], [...labIds], JSON.stringify(pilot)],
    );
    console.log({
      pilotRows: pilot.length,
      pilotUniqueEvents: pilotIds.size,
      pilotUniqueShipments: new Set(pilot.map((event) => event.awb)).size,
      sandboxJournalUniqueEvents: labIds.size,
      journalEventsAlsoInPilot: [...labIds].filter((id) => pilotIds.has(id)).length,
    });
    console.table(rows);
    // The tenant seed is rekeyed and retimed. Compare its documented stable
    // fields as counts, without treating aggregate agreement as row identity.
    const { rows: cohort } = await db.query(
      `WITH expected AS (
        SELECT jsonb_build_array(brand,reason_code,preferred) AS distribution_key,count(*) n
        FROM jsonb_to_recordset($3::jsonb) AS p(brand text,reason_code text,preferred text)
        GROUP BY 1
      ), observed AS (
        SELECT jsonb_build_array(n.brand,n.reason,n.preferred) AS distribution_key,count(*) n
        FROM rescue.tenants t JOIN rescue.ndrs n ON n.tenant_id=t.id
        WHERE t.credential_hash=$1 AND NOT (n.external_id=ANY($2::text[]))
        GROUP BY 1
      )
      SELECT COALESCE(sum(expected.n),0)::int AS pilot_events,
        COALESCE(sum(observed.n),0)::int AS tenant_events_excluding_journaled_checks,
        count(*) FILTER(WHERE expected.n IS DISTINCT FROM observed.n)::int AS different_groups,
        COALESCE(sum(abs(COALESCE(expected.n,0)-COALESCE(observed.n,0))),0)::int AS absolute_count_difference
      FROM expected FULL JOIN observed USING(distribution_key)`,
      [fingerprint, [...labIds], JSON.stringify(pilot)],
    );
    console.table(cohort);
    if (configure) {
      const journalKey = parseEnv(readFileSync(base + "sandbox.env", "utf8")).TMS_API_KEY;
      const checks = rows.find((row) => row.origin === "recorded_sandbox_checks");
      const distribution = cohort[0];
      if (journalKey?.trim() !== key || !labIds.size || labIds.size > 100 ||
        [...labIds].some((id) => !/^[\w-]{1,128}$/.test(id) || pilotIds.has(id)) ||
        checks?.ndr_events !== labIds.size || pilotIds.size !== pilot.length ||
        distribution.pilot_events !== pilot.length || distribution.different_groups !== 0)
        throw Error("pilot cohort unverified");
      const { rows: [seed] } = await db.query(
        `SELECT to_char(max(n.discovered_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cutoff
         FROM rescue.tenants t JOIN rescue.ndrs n ON n.tenant_id=t.id
         WHERE t.credential_hash=$1 AND NOT (n.external_id=ANY($2::text[]))`,
        [fingerprint, [...labIds]],
      );
      if (!seed.cutoff) throw Error("pilot cohort unavailable");
      // Preserve PostgreSQL microsecond accuracy in the persisted boundary.
      writeFileSync(".env.workstation-cohorts", [
        "OPS_WORKSTATION_COHORT_TENANT=" + fingerprint,
        "OPS_WORKSTATION_CHECK_IDS=" + [...labIds].sort().join(","),
        `OPS_WORKSTATION_PILOT_THROUGH="${seed.cutoff}"`,
        "",
      ].join("\n"), { mode: 0o600 });
      console.info("Verified workstation cohort settings written to ignored .env.workstation-cohorts.");
    }
    const { rows: elapsed } = await db.query(
      `WITH shipments AS (
        SELECT n.shipment_id, min(coalesce(n.attempted_at,n.discovered_at)) AS started,
          min(c.outreach_at) AS outreach,
          min(c.resolved_at) AS resolved
        FROM rescue.tenants t JOIN rescue.ndrs n ON n.tenant_id=t.id
        LEFT JOIN rescue.conversations c ON (c.tenant_id,c.ndr_id)=(n.tenant_id,n.id)
        WHERE t.credential_hash=$1 AND NOT (n.external_id=ANY($2::text[]))
        GROUP BY n.shipment_id
      ), durations AS (
        SELECT extract(epoch FROM resolved-started)/60 AS minutes,
          extract(epoch FROM resolved-outreach)/60 AS outreach_minutes
        FROM shipments WHERE resolved IS NOT NULL
      )
      SELECT count(*) FILTER (WHERE minutes>=0)::int AS resolution_samples,
        round(min(minutes) FILTER (WHERE minutes>=0),1) AS min_minutes,
        round(avg(minutes) FILTER (WHERE minutes>=0),1) AS mean_minutes,
        round(max(minutes) FILTER (WHERE minutes>=0),1) AS max_minutes,
        count(*) FILTER (WHERE outreach_minutes>=0)::int AS outreach_resolution_samples,
        round(avg(outreach_minutes) FILTER (WHERE outreach_minutes>=0),1) AS outreach_mean_minutes
      FROM durations`,
      [fingerprint, [...labIds]],
    );
    console.table(elapsed);
    const { rows: checkpoints } = await db.query(
      `SELECT c.status,c.page AS next_page,c.completed_at
       FROM rescue.sync_checkpoints c JOIN rescue.tenants t ON t.id=c.tenant_id
       WHERE t.credential_hash=$1 ORDER BY c.status`,
      [fingerprint],
    );
    console.table(checkpoints);
  } finally {
    await db.end();
  }
}

audit().catch(() => {
  console.error("Audit unavailable. Check the local database, sandbox tenant and private pilot files.");
  process.exitCode = 1;
});
