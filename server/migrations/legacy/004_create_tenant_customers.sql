CREATE TABLE IF NOT EXISTS tenant_customers (
    tenant_customer_id VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    customer_id        VARCHAR(36) NOT NULL,
    marketing_consent  TINYINT(1)  NOT NULL DEFAULT 0,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    first_visit_at     DATETIME    NULL,
    last_visit_at      DATETIME    NULL,
    notes              TEXT        NULL,
    created_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_tenant_customers          PRIMARY KEY (tenant_customer_id),
    CONSTRAINT uq_tenant_customers_pair     UNIQUE KEY  (tenant_id, customer_id),
    CONSTRAINT fk_tenant_customers_tenant   FOREIGN KEY (tenant_id)   REFERENCES tenants(tenant_id)             ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_customers_customer FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_tenant_customer_status   CHECK (status IN ('active','blocked','deleted')),

    INDEX idx_tenant_customers_tenant       (tenant_id),
    INDEX idx_tenant_customers_customer     (customer_id),
    INDEX idx_tenant_customers_status       (tenant_id, status)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
