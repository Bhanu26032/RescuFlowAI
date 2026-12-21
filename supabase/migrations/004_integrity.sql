BEGIN;
SET LOCAL search_path=rescue,pg_catalog;
-- State, lease and receipt updates are separate from the authorized identity.
CREATE FUNCTION preserve_action() RETURNS trigger LANGUAGE plpgsql SET search_path=rescue,pg_catalog AS $$
BEGIN
 IF (OLD.id,OLD.tenant_id,OLD.shipment_id,OLD.confirmation,OLD.kind,OLD.payload,OLD.digest,OLD.idem,OLD.created_at)
 IS DISTINCT FROM
 (NEW.id,NEW.tenant_id,NEW.shipment_id,NEW.confirmation,NEW.kind,NEW.payload,NEW.digest,NEW.idem,NEW.created_at)
 OR (OLD.conversation_id IS NOT NULL AND NEW.conversation_id IS DISTINCT FROM OLD.conversation_id)
 OR NEW.attempts<OLD.attempts
 OR (OLD.state IN ('SUCCEEDED','FAILED') AND NEW.state<>OLD.state)
 THEN RAISE EXCEPTION 'immutable action'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_action BEFORE UPDATE ON action_ledger FOR EACH ROW EXECUTE FUNCTION preserve_action();
CREATE INDEX ON action_ledger(tenant_id,shipment_id,created_at);
CREATE INDEX ON conversation_events(tenant_id,kind,conversation_id);
-- Separate inbound buckets from TMS reservations, including for invalid keys.
CREATE TABLE evaluator_limits (
 bucket text PRIMARY KEY, started timestamptz NOT NULL, hits integer NOT NULL CHECK(hits>0)
);
CREATE INDEX ON evaluator_limits(started);
COMMIT;
