BEGIN;
SET LOCAL search_path=rescue,pg_catalog;
CREATE TABLE worker_heartbeats (
 tenant_id uuid PRIMARY KEY REFERENCES tenants,
 seen_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE evaluation_runs (
 id uuid PRIMARY KEY,
 started timestamptz NOT NULL DEFAULT clock_timestamp(),
 mode text NOT NULL CHECK(mode IN ('controlled','genuine','smoke','live')),
 status text NOT NULL CHECK(status IN ('running','completed','stopped','failed')),
 summary jsonb
);
COMMIT;
