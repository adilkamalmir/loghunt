CREATE TABLE IF NOT EXISTS security_audit_events (
  seq BIGSERIAL PRIMARY KEY,
  id UUID NOT NULL UNIQUE,
  event_type VARCHAR(64) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  target_resource VARCHAR(128) NOT NULL,
  outcome VARCHAR(16) NOT NULL,
  reason_code VARCHAR(64) NOT NULL,
  source_service VARCHAR(32) NOT NULL,
  correlation_id UUID NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  prev_hash CHAR(64) NOT NULL,
  event_hash CHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_event_type ON security_audit_events(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_occurred_at ON security_audit_events(occurred_at DESC);
