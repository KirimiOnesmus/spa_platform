CREATE TABLE IF NOT EXISTS staff_id_cards (
    card_id            VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    user_id            VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NULL,
    card_number        VARCHAR(32)  NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'active',
    issued_by          VARCHAR(36)  NULL,
    issued_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deactivated_at     TIMESTAMP    NULL,
    deactivated_reason VARCHAR(255) NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_staff_id_cards            PRIMARY KEY (card_id),
    CONSTRAINT uq_staff_id_cards_number     UNIQUE KEY  (tenant_id, card_number),
    CONSTRAINT fk_staff_id_cards_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_user       FOREIGN KEY (user_id)   REFERENCES users(user_id)      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_id_cards_status    CHECK (status IN ('active','inactive','lost','replaced')),

    -- "One active card per user" cannot be a partial unique index in MySQL, so the
    -- service enforces it inside the issue transaction. This index makes that check cheap.
    INDEX idx_staff_id_cards_user_status    (tenant_id, user_id, status),
    INDEX idx_staff_id_cards_branch         (tenant_id, branch_id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
