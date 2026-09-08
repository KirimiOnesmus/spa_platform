CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_id   VARCHAR(36)  NOT NULL,
    user_id    VARCHAR(36)  NOT NULL,
    tenant_id  VARCHAR(36)  NULL,
    token_hash VARCHAR(255) NOT NULL,
    family_id  VARCHAR(36)  NOT NULL,
    is_revoked TINYINT(1)   NOT NULL DEFAULT 0,
    ip_address VARCHAR(45)  NULL,
    user_agent VARCHAR(500) NULL,
    expires_at TIMESTAMP    NOT NULL,
    used_at    TIMESTAMP    NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_refresh_tokens         PRIMARY KEY (token_id),
    CONSTRAINT uq_refresh_tokens_hash    UNIQUE KEY  (token_hash),
    CONSTRAINT fk_refresh_tokens_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_refresh_tokens_user        (user_id),
    INDEX idx_refresh_tokens_family      (family_id),
    INDEX idx_refresh_tokens_expiry      (expires_at),
    INDEX idx_refresh_tokens_user_active (user_id, is_revoked, expires_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
