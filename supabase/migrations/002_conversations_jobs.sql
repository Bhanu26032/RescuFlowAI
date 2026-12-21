BEGIN;
SET LOCAL search_path = rescue, pg_catalog;
ALTER TABLE rate_limits ADD COLUMN feed_available timestamptz NOT NULL DEFAULT now();

ALTER TABLE ndrs ADD UNIQUE(tenant_id,id),
 ADD UNIQUE(tenant_id,id,shipment_id),
 ADD COLUMN brand text,
 ADD COLUMN preferred text CHECK(preferred IN ('en','hi','hinglish','ta')),
 ADD COLUMN attempted_at timestamptz,
 ADD COLUMN discovered_at timestamptz;
UPDATE ndrs SET discovered_at=synced_at;
ALTER TABLE ndrs ALTER COLUMN discovered_at SET DEFAULT now(), ALTER COLUMN discovered_at SET NOT NULL;

CREATE TABLE brands (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
 name text NOT NULL, tone text NOT NULL DEFAULT 'neutral' CHECK(tone IN ('neutral','warm','formal')),
 opening text NOT NULL DEFAULT 'standard' CHECK(opening IN ('standard','brief')),
 languages text[] NOT NULL DEFAULT '{en,hi,hinglish,ta}',
 actions text[] NOT NULL DEFAULT '{reattempt,address,payment-mode,rto}',
 active boolean NOT NULL DEFAULT true,
 CHECK(cardinality(languages)>0 AND languages <@ ARRAY['en','hi','hinglish','ta']),
 CHECK(actions <@ ARRAY['reattempt','address','payment-mode','rto']),
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,name)
);
CREATE TABLE operators (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
 login text NOT NULL, role text NOT NULL CHECK(role IN ('operator','supervisor','administrator')),
 salt bytea NOT NULL, password_hash bytea NOT NULL, active boolean NOT NULL DEFAULT true,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,login)
);
CREATE TABLE operator_sessions (
 digest text PRIMARY KEY, tenant_id uuid NOT NULL, operator_id uuid NOT NULL,
 expires timestamptz NOT NULL, revoked_at timestamptz,
 FOREIGN KEY(tenant_id,operator_id) REFERENCES operators(tenant_id,id)
);
CREATE TABLE conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,
 ndr_id uuid NOT NULL, shipment_id uuid NOT NULL, brand_id uuid NOT NULL,
 reason text NOT NULL, preferred text CHECK(preferred IN ('en','hi','hinglish','ta')),
 language text CHECK(language IN ('en','hi','hinglish','ta')),
 state text NOT NULL DEFAULT 'NEW' CHECK(state IN ('NEW','AWAITING_REPLY','COLLECTING_DETAILS','AWAITING_CONFIRMATION','EXECUTING_ACTION','ACTION_UNCERTAIN','RESOLVED','ESCALATED','CLOSED','OPTED_OUT')),
 owner text NOT NULL DEFAULT 'automation' CHECK(owner IN ('automation','human')),
 operator_id uuid, version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 confirmation uuid, outreach_at timestamptz, latency_ms bigint, reminder_at timestamptz,
 replied_at timestamptz, resolved_at timestamptz, escalation text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,ndr_id,shipment_id) REFERENCES ndrs(tenant_id,id,shipment_id),
 FOREIGN KEY(tenant_id,brand_id) REFERENCES brands(tenant_id,id),
 FOREIGN KEY(tenant_id,operator_id) REFERENCES operators(tenant_id,id),
 CHECK((owner='human')=(operator_id IS NOT NULL)),
 UNIQUE(tenant_id,ndr_id), UNIQUE(tenant_id,id), UNIQUE(tenant_id,id,shipment_id)
);
CREATE INDEX ON conversations(tenant_id,state,updated_at);
CREATE INDEX ON conversations(tenant_id,shipment_id);
CREATE INDEX ON shipments(tenant_id,contact);
CREATE TABLE messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 sender text NOT NULL CHECK(sender IN ('customer','agent','operator','system')),
 seq integer NOT NULL CHECK(seq>0), content bytea NOT NULL, request_id uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('received','published')), at timestamptz NOT NULL DEFAULT now(),
 operator_id uuid, FOREIGN KEY(tenant_id,operator_id) REFERENCES operators(tenant_id,id),
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id),
 UNIQUE(tenant_id,conversation_id,seq), UNIQUE(tenant_id,conversation_id,sender,request_id)
);
CREATE TABLE conversation_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 version integer NOT NULL, kind text NOT NULL, old_state text, new_state text NOT NULL,
 operator_id uuid, detail bytea, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(tenant_id,operator_id) REFERENCES operators(tenant_id,id),
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id),
 UNIQUE(tenant_id,conversation_id,version)
);
CREATE TABLE confirmations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 shipment_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('reattempt','address','rto','payment-mode')),
 payload bytea NOT NULL, digest text NOT NULL, version integer NOT NULL,
 status text NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','accepted','invalidated')),
 created_at timestamptz NOT NULL DEFAULT now(), accepted_at timestamptz, invalidated_at timestamptz,
 FOREIGN KEY(tenant_id,conversation_id,shipment_id) REFERENCES conversations(tenant_id,id,shipment_id),
 UNIQUE(tenant_id,conversation_id,id)
);
CREATE UNIQUE INDEX one_proposal ON confirmations(tenant_id,conversation_id) WHERE status='proposed';
ALTER TABLE conversations ADD FOREIGN KEY(tenant_id,id,confirmation) REFERENCES confirmations(tenant_id,conversation_id,id);
ALTER TABLE action_ledger ADD COLUMN conversation_id uuid,
 ADD FOREIGN KEY(tenant_id,conversation_id,shipment_id) REFERENCES conversations(tenant_id,id,shipment_id);
CREATE INDEX ON action_ledger(tenant_id,conversation_id);
CREATE TABLE customer_tokens (
 digest text PRIMARY KEY, tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 expires timestamptz NOT NULL, revoked_at timestamptz,
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id)
);
CREATE TABLE evaluator_credentials (
 digest text PRIMARY KEY, tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 ciphertext bytea NOT NULL, expires timestamptz NOT NULL,
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id),
 UNIQUE(tenant_id,conversation_id)
);
CREATE INDEX ON evaluator_credentials(tenant_id,expires);
CREATE TABLE scheduled_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants,
 kind text NOT NULL CHECK(kind IN ('poll_open','poll_closed','initialize','outreach','reminder','escalate','action','opt_out','overdue')),
 ndr_id uuid, conversation_id uuid, correlation uuid,
 dedupe text NOT NULL, priority int NOT NULL, due timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','running','done','cancelled','waiting','dead')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), max_attempts integer NOT NULL DEFAULT 6 CHECK(max_attempts>0),
 lease uuid, expires timestamptz, error_code text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='running')=(lease IS NOT NULL AND expires IS NOT NULL)),
 CHECK((kind='initialize')=(ndr_id IS NOT NULL)),
 CHECK((kind IN ('opt_out','action'))=(correlation IS NOT NULL)),
 CHECK((kind NOT IN ('initialize','poll_open','poll_closed'))=(conversation_id IS NOT NULL)),
 FOREIGN KEY(tenant_id,correlation) REFERENCES action_ledger(tenant_id,confirmation),
 FOREIGN KEY(tenant_id,ndr_id) REFERENCES ndrs(tenant_id,id),
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id),
 UNIQUE(tenant_id,dedupe)
);
CREATE INDEX jobs_due ON scheduled_jobs(tenant_id,priority,due) WHERE status='ready';
CREATE INDEX jobs_reclaim ON scheduled_jobs(tenant_id,expires) WHERE status='running';
CREATE INDEX ON scheduled_jobs(tenant_id,conversation_id,status);

-- One durable initialization per open NDR, including pre-upgrade rows.
CREATE FUNCTION schedule_ndr() RETURNS trigger LANGUAGE plpgsql SET search_path=rescue,pg_catalog AS $$
BEGIN
 IF NEW.status='open' THEN
   INSERT INTO scheduled_jobs(tenant_id,kind,ndr_id,dedupe,priority)
   VALUES(NEW.tenant_id,'initialize',NEW.id,'initialize:'||NEW.id,4)
   ON CONFLICT(tenant_id,dedupe) DO UPDATE SET status='ready',attempts=0,due=now(),updated_at=now()
   WHERE scheduled_jobs.status='done' AND NOT EXISTS(
     SELECT 1 FROM conversations WHERE tenant_id=NEW.tenant_id AND ndr_id=NEW.id
   ) AND EXISTS (
     SELECT 1 FROM shipments s WHERE s.tenant_id=NEW.tenant_id AND s.id=NEW.shipment_id
     AND s.contact IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM opt_outs o WHERE o.tenant_id=s.tenant_id AND o.contact=s.contact
     )
   );
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER schedule_open AFTER INSERT OR UPDATE OF status ON ndrs FOR EACH ROW EXECUTE FUNCTION schedule_ndr();
INSERT INTO scheduled_jobs(tenant_id,kind,ndr_id,dedupe,priority)
 SELECT tenant_id,'initialize',id,'initialize:'||id,4 FROM ndrs WHERE status='open';
COMMIT;
