BEGIN;
SET LOCAL search_path=rescue,pg_catalog;
CREATE TABLE desk_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 tenant_id uuid NOT NULL, operator_id uuid NOT NULL,
 at timestamptz NOT NULL DEFAULT clock_timestamp(),
 kind text NOT NULL CHECK(kind IN ('brand','history')),
 subject uuid NOT NULL, policy jsonb,
 FOREIGN KEY(tenant_id,operator_id) REFERENCES operators(tenant_id,id)
);
CREATE INDEX audit_recent ON desk_audit(tenant_id,at DESC);
CREATE INDEX ndr_range ON ndrs(tenant_id,coalesce(attempted_at,discovered_at));
CREATE INDEX activity ON conversations(tenant_id,updated_at DESC,id);
CREATE INDEX review_jobs ON scheduled_jobs(tenant_id,status,conversation_id);
CREATE INDEX timeline_source ON shipment_events(tenant_id,source,kind,shipment_id);
ALTER TABLE sync_checkpoints ADD COLUMN completed_at timestamptz;
CREATE FUNCTION record_sync() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.lease IS NOT NULL AND NEW.lease IS NULL AND NEW.page=1 AND NEW.due>now() THEN NEW.completed_at=clock_timestamp(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sync_time BEFORE UPDATE OF page ON sync_checkpoints FOR EACH ROW EXECUTE FUNCTION record_sync();
COMMIT;
