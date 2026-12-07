ALTER TABLE auth_tokens
  DROP CONSTRAINT IF EXISTS chk_purpose_valid;

ALTER TABLE auth_tokens
  ADD CONSTRAINT chk_purpose_valid
  CHECK (purpose IN ('email_verification', 'password_reset', 'magic_link', 'oauth_exchange'));
