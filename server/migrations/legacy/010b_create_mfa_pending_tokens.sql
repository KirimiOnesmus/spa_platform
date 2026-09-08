CREATE TABLE IF NOT EXISTS mfa_pending_tokens (
    token_id   VARCHAR(36)  NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    user_id    VARCHAR(36)  NOT NULL,
    expires_at TIMESTAMP    NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_mfa_pending_tokens       PRIMARY KEY (token_id),
    CONSTRAINT uq_mfa_pending_tokens_user  UNIQUE KEY  (user_id),
    CONSTRAINT uq_mfa_pending_tokens_hash  UNIQUE KEY  (token_hash),
    CONSTRAINT fk_mfa_pending_tokens_user  FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_mfa_pending_tokens_expires   (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
