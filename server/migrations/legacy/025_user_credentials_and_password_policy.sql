-- User provisioning security and notification support
ALTER TABLE users
  ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0 AFTER password_changed_at;

CREATE INDEX idx_users_must_change_password ON users (must_change_password, status);

-- System-wide credential notification templates. Tenant-specific templates can override these.
INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
VALUES
  (UUID(), NULL, 'auth.welcome', 'email', 'en',
   'Your SPA Platform account',
   '<p>Hello {{recipient_name}},</p><p>Your SPA Platform account has been created.</p><p><strong>Email:</strong> {{email}}<br><strong>Temporary password:</strong> {{temporary_password}}<br><strong>Role:</strong> {{role}}</p><p>For security, you must change this password the first time you sign in.</p><p>Please sign in using the management portal.</p>',
   JSON_ARRAY('recipient_name','email','temporary_password','role'), 1)
ON DUPLICATE KEY UPDATE
  subject = VALUES(subject),
  body = VALUES(body),
  variables = VALUES(variables),
  is_system = 1;
