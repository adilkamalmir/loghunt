CREATE TABLE IF NOT EXISTS job_search_entries (
  owner_id UUID NOT NULL,
  id UUID NOT NULL,
  activity_date CHAR(10) NOT NULL,
  category VARCHAR(64) NOT NULL,
  contact_method VARCHAR(64) NOT NULL,
  outcome VARCHAR(64) NOT NULL,
  encrypted_payload TEXT NOT NULL,
  encryption_key_version VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (owner_id, id)
);

CREATE INDEX IF NOT EXISTS idx_entries_owner_date
  ON job_search_entries (owner_id, activity_date DESC);
