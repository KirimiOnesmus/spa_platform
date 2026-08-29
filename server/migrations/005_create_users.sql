CREATE TABLE IF NOT EXISTS users (
    user_id             VARCHAR(36)  NOT NULL,
    tenant_id           VARCHAR(36)  NULL,
    role                VARCHAR(30)  NOT NULL,
    name                VARCHAR(150) NOT NULL,
    email               VARCHAR(150) NOT NULL,
    phone               VARCHAR(20)  NULL,
    password_hash       VARCHAR(255) NOT NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'active',
    totp_secret         VARCHAR(255) NULL,
    totp_enabled        TINYINT(1)   NOT NULL DEFAULT 0,
    totp_verified_at    TIMESTAMP    NULL,
    failed_login_attempts INT        NOT NULL DEFAULT 0,
    locked_until        TIMESTAMP    NULL,
    last_login_at       TIMESTAMP    NULL,
    password_changed_at TIMESTAMP    NULL,
    email_verified      TINYINT(1)   NOT NULL DEFAULT 0,
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by          VARCHAR(36)  NULL,

    CONSTRAINT pk_users          PRIMARY KEY (user_id),
    CONSTRAINT uq_users_email    UNIQUE KEY  (email),
    CONSTRAINT fk_users_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_users_role    CHECK (role IN ('system_admin','owner','manager','dispatch_officer','staff')),
    CONSTRAINT chk_users_status  CHECK (status IN ('active','inactive','suspended')),
    CONSTRAINT chk_users_tenant_role CHECK (
        (role = 'system_admin' AND tenant_id IS NULL)
        OR
        (role != 'system_admin' AND tenant_id IS NOT NULL)
    ),

    INDEX idx_users_tenant       (tenant_id),
    INDEX idx_users_tenant_role  (tenant_id, role),
    INDEX idx_users_status       (tenant_id, status),
    INDEX idx_users_email        (email)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
