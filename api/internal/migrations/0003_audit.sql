CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS audit_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product text NOT NULL CONSTRAINT audit_events_product_check CHECK (product IN ('aquiles', 'loopgate', 'horsepass', 'sylux')),
    event_type text NOT NULL,
    entity_id text NOT NULL,
    entity_type text NOT NULL,
    actor text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    correlation_id uuid NOT NULL,
    result text NOT NULL CONSTRAINT audit_events_result_check CHECK (result IN ('success', 'failure', 'partial')),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    before_state jsonb,
    after_state jsonb,
    idempotency_key text
);

CREATE UNIQUE INDEX IF NOT EXISTS audit_events_idempotency_key_uidx
    ON audit_events (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS audit_events_occurred_at_idx ON audit_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_product_occurred_at_idx ON audit_events (product, occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_event_type_idx ON audit_events (event_type);
CREATE INDEX IF NOT EXISTS audit_events_entity_id_idx ON audit_events (entity_id);
CREATE INDEX IF NOT EXISTS audit_events_correlation_id_idx ON audit_events (correlation_id);
CREATE INDEX IF NOT EXISTS audit_events_actor_idx ON audit_events (actor);
CREATE INDEX IF NOT EXISTS audit_events_metadata_gin_idx ON audit_events USING GIN (metadata);

CREATE TABLE IF NOT EXISTS audit_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES audit_events (id) ON DELETE CASCADE,
    product text,
    event_type text,
    payload jsonb NOT NULL,
    status text NOT NULL DEFAULT 'pending' CONSTRAINT audit_outbox_status_check CHECK (status IN ('pending', 'processing', 'published', 'failed')),
    attempts int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_attempt_at timestamptz,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    last_error text,
    locked_by text,
    locked_until timestamptz
);

CREATE INDEX IF NOT EXISTS audit_outbox_status_next_attempt_at_idx ON audit_outbox (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS audit_outbox_event_id_idx ON audit_outbox (event_id);
CREATE INDEX IF NOT EXISTS audit_outbox_created_at_idx ON audit_outbox (created_at DESC);
