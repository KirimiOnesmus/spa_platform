CREATE TABLE IF NOT EXISTS tenants (
    tenant_id         VARCHAR(36)  NOT NULL,
    name              VARCHAR(150) NOT NULL,
    slug              VARCHAR(100) NOT NULL,
    logo_path         VARCHAR(255) NULL,
    primary_color     VARCHAR(20)  NULL,
    secondary_color   VARCHAR(20)  NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'trial',
    subscription_plan VARCHAR(50)  NULL,
    default_timezone  VARCHAR(50)  NOT NULL DEFAULT 'Africa/Nairobi',
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_tenants       PRIMARY KEY (tenant_id),
    CONSTRAINT uq_tenants_slug  UNIQUE KEY  (slug),
    CONSTRAINT chk_tenant_status CHECK (status IN ('trial','active','suspended','closed'))
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
