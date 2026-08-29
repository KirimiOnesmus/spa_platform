
CREATE TABLE IF NOT EXISTS platform_settings (
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    description   VARCHAR(500) NULL,
    is_secret     BOOLEAN      NOT NULL DEFAULT FALSE,  -- if TRUE, value is encrypted
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                               ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_platform_settings PRIMARY KEY (setting_key)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tenant_settings (
    setting_id    VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    branch_id     VARCHAR(36)  NULL,        -- NULL = applies to entire tenant
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                               ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_tenant_settings          PRIMARY KEY (setting_id),
    CONSTRAINT uq_tenant_settings_key      UNIQUE KEY  (tenant_id, branch_id, setting_key),
    CONSTRAINT fk_tenant_settings_tenant   FOREIGN KEY (tenant_id)
        REFERENCES tenants(tenant_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_settings_branch   FOREIGN KEY (branch_id)
        REFERENCES branches(branch_id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    INDEX idx_tenant_settings_tenant       (tenant_id),
    INDEX idx_tenant_settings_branch       (tenant_id, branch_id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;