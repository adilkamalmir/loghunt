CREATE TABLE IF NOT EXISTS staged_email_drafts (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  activity_date DATE NOT NULL,
  contact_method TEXT NOT NULL,
  outcome TEXT NOT NULL,
  encrypted_payload TEXT NOT NULL,
  encryption_key_version TEXT NOT NULL,
  duplicate_warning BOOLEAN NOT NULL DEFAULT FALSE,
  sin_redacted_warning BOOLEAN NOT NULL DEFAULT FALSE,
  missing_fields TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staged_email_drafts_user_expires
  ON staged_email_drafts (user_id, expires_at);
