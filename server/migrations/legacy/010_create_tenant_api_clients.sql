CREATE TABLE IF NOT EXISTS tenant_api_clients (
    client_id          VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    name               VARCHAR(150) NOT NULL,
    client_key         VARCHAR(100) NOT NULL,
    client_secret_hash VARCHAR(255) NOT NULL,
    allowed_origins    TEXT         NULL,
    is_active          TINYINT(1)   NOT NULL DEFAULT 1,
    last_used_at       TIMESTAMP    NULL,
    created_by         VARCHAR(36)  NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_tenant_api_clients        PRIMARY KEY (client_id),
    CONSTRAINT uq_tenant_api_clients_key    UNIQUE KEY  (client_key),
    CONSTRAINT fk_tenant_api_clients_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_tenant_api_clients_tenant     (tenant_id),
    INDEX idx_tenant_api_clients_key        (client_key)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
