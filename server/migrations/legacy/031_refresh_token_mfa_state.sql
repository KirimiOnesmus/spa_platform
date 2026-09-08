-- Carry the MFA state of a session on the refresh token itself. Previously the
-- rotated access token derived mfaVerified from users.totp_enabled, which granted
-- an MFA-verified token to a session that had never completed a challenge.
ALTER TABLE refresh_tokens
  ADD COLUMN mfa_verified TINYINT(1) NOT NULL DEFAULT 0;

CREATE INDEX idx_refresh_tokens_family_mfa ON refresh_tokens (family_id, mfa_verified);
