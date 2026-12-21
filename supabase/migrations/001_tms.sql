BEGIN;
CREATE SCHEMA rescue;
REVOKE ALL ON SCHEMA rescue FROM PUBLIC;
SET LOCAL search_path = rescue, pg_catalog;

CREATE TABLE tenants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 credential_hash text UNIQUE NOT NULL
);
CREATE TABLE shipments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants,
 awb text NOT NULL, contact text,
 UNIQUE (tenant_id,awb), UNIQUE (tenant_id,id)
);
CREATE TABLE ndrs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, shipment_id uuid NOT NULL,
 external_id text NOT NULL, reason text NOT NULL,
 status text NOT NULL CHECK(status IN ('open','closed')),
 synced_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,shipment_id) REFERENCES shipments(tenant_id,id),
 UNIQUE (tenant_id,external_id)
);
CREATE INDEX ON ndrs(tenant_id,shipment_id);
CREATE INDEX ON ndrs(tenant_id,status,synced_at);
CREATE TABLE shipment_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 tenant_id uuid NOT NULL, shipment_id uuid NOT NULL,
 event_key text NOT NULL, kind text NOT NULL, source text NOT NULL,
 correlation uuid, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY (tenant_id,shipment_id) REFERENCES shipments(tenant_id,id),
 UNIQUE (tenant_id,shipment_id,event_key)
);
CREATE INDEX ON shipment_events(tenant_id,shipment_id,at,id);
CREATE TABLE action_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, shipment_id uuid NOT NULL,
 confirmation uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('reattempt','address','payment-mode','rto','opt-out')),
 payload bytea NOT NULL, digest text NOT NULL,
 idem uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','IN_PROGRESS','UNCERTAIN','FAILED','SUCCEEDED')),
 attempts int NOT NULL DEFAULT 0, lease uuid, expires timestamptz,
 error_code text, result_ref text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,confirmation),
 FOREIGN KEY (tenant_id,shipment_id) REFERENCES shipments(tenant_id,id)
);
CREATE UNIQUE INDEX one_active_change ON action_ledger(tenant_id,shipment_id)
 WHERE state IN ('PENDING','IN_PROGRESS','UNCERTAIN') AND kind <> 'opt-out';
CREATE INDEX ON action_ledger(tenant_id,state,expires);
CREATE TABLE opt_outs (
 tenant_id uuid NOT NULL REFERENCES tenants, contact text NOT NULL,
 synced boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,contact)
);
CREATE TABLE sync_checkpoints (
 tenant_id uuid NOT NULL REFERENCES tenants, status text NOT NULL CHECK(status IN ('open','closed')),
 page int NOT NULL DEFAULT 1 CHECK(page>0), due timestamptz NOT NULL DEFAULT now(),
 lease uuid, expires timestamptz, PRIMARY KEY(tenant_id,status)
);
CREATE TABLE rate_limits (
 credential_hash text PRIMARY KEY,
 available timestamptz NOT NULL DEFAULT now()
);
COMMIT;
