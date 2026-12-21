BEGIN;
SET LOCAL search_path=rescue,pg_catalog;
ALTER TABLE conversations ADD COLUMN collected bytea;
CREATE INDEX ON evaluator_credentials(expires);
CREATE TABLE ai_usage(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, conversation_id uuid NOT NULL,
 provider text NOT NULL, model text NOT NULL, prompt_version text NOT NULL,
 input_tokens integer CHECK(input_tokens>=0), output_tokens integer CHECK(output_tokens>=0),
 duration_ms integer NOT NULL CHECK(duration_ms>=0), outcome text NOT NULL,
 estimated_usd numeric(20,10) CHECK(estimated_usd>=0), pricing_date date,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id)
);
CREATE INDEX ON ai_usage(tenant_id,conversation_id,created_at);
COMMIT;
