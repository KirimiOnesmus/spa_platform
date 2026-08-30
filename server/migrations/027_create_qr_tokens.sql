-- Only the SHA-256 hash is stored. The raw token exists solely inside the printed
-- QR code, so a database compromise does not yield working badges.
CREATE TABLE IF NOT EXISTS qr_tokens (
    qr_token_id  VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NOT NULL,
    card_id      VARCHAR(36)  NOT NULL,
    token_hash   VARCHAR(255) NOT NULL,
    purpose      VARCHAR(30)  NOT NULL DEFAULT 'staff_id',
    version      INT          NOT NULL DEFAULT 1,
    is_active    TINYINT(1)   NOT NULL DEFAULT 1,
    issued_by    VARCHAR(36)  NULL,
    rotated_at   TIMESTAMP    NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_qr_tokens          PRIMARY KEY (qr_token_id),
    CONSTRAINT uq_qr_tokens_hash     UNIQUE KEY  (token_hash),
    CONSTRAINT fk_qr_tokens_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_qr_tokens_card     FOREIGN KEY (card_id)   REFERENCES staff_id_cards(card_id)   ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT chk_qr_tokens_purpose CHECK (purpose IN ('staff_id')),

    INDEX idx_qr_tokens_card_active  (card_id, is_active),
    INDEX idx_qr_tokens_tenant       (tenant_id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
