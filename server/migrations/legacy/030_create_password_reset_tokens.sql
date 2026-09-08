CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_id     VARCHAR(36)  NOT NULL,
    user_id      VARCHAR(36)  NOT NULL,
    token_hash   VARCHAR(255) NOT NULL,
    expires_at   TIMESTAMP    NOT NULL,
    used_at      TIMESTAMP    NULL,
    requested_ip VARCHAR(45)  NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_password_reset_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_password_reset_tokens_hash UNIQUE KEY  (token_hash),
    CONSTRAINT fk_password_reset_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_password_reset_tokens_user    (user_id, used_at),
    INDEX idx_password_reset_tokens_expires (expires_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- System reset template. Tenant-specific rows with the same key override this one.
INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
VALUES
  (UUID(), NULL, 'auth.password_reset', 'email', 'en',
   'Reset your SPA Platform password',
   '<p>Hello {{recipient_name}},</p><p>A password reset was requested for your SPA Platform account. Use the link below to choose a new password:</p><p><a href="{{reset_url}}">Reset my password</a></p><p>This link expires in {{expires_minutes}} minutes and can only be used once. If you did not request this, no action is needed — your current password remains active.</p>',
   JSON_ARRAY('recipient_name','reset_url','expires_minutes'), 1)
ON DUPLICATE KEY UPDATE
  subject = VALUES(subject),
  body = VALUES(body),
  variables = VALUES(variables),
  is_system = 1;
