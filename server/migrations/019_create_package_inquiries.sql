CREATE TABLE IF NOT EXISTS package_inquiries (
    inquiry_id         VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    branch_id          VARCHAR(36)   NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    title              VARCHAR(200)  NOT NULL,
    description        TEXT          NULL,
    status             VARCHAR(20)   NOT NULL DEFAULT 'pending',
    quoted_price       DECIMAL(10,2) NULL,
    deposit_required   DECIMAL(10,2) NULL,
    deposit_paid       TINYINT(1)    NOT NULL DEFAULT 0,
    final_price        DECIMAL(10,2) NULL,
    scheduled_date     DATE          NULL,
    scheduled_time     TIME          NULL,
    notes              TEXT          NULL,
    internal_notes     TEXT          NULL,
    assigned_to        VARCHAR(36)   NULL,
    expires_at         TIMESTAMP     NULL,
    confirmed_at       TIMESTAMP     NULL,
    completed_at       TIMESTAMP     NULL,
    cancelled_at       TIMESTAMP     NULL,
    cancellation_reason TEXT         NULL,
    created_by         VARCHAR(36)   NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_package_inquiries             PRIMARY KEY (inquiry_id),
    CONSTRAINT fk_package_inquiries_tenant      FOREIGN KEY (tenant_id)          REFERENCES tenants(tenant_id)                ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_branch      FOREIGN KEY (branch_id)          REFERENCES branches(branch_id)               ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_customer    FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_assigned    FOREIGN KEY (assigned_to)        REFERENCES users(user_id)                    ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT chk_package_inquiry_status       CHECK (status IN ('pending','quoted','accepted','deposit_paid','confirmed','completed','cancelled')),

    INDEX idx_package_inquiries_tenant          (tenant_id),
    INDEX idx_package_inquiries_customer        (tenant_customer_id),
    INDEX idx_package_inquiries_status          (tenant_id, status),
    INDEX idx_package_inquiries_assigned        (assigned_to),
    INDEX idx_package_inquiries_branch          (branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS package_inquiry_services (
    item_id     VARCHAR(36) NOT NULL,
    inquiry_id  VARCHAR(36) NOT NULL,
    service_id  VARCHAR(36) NOT NULL,
    quantity    INT         NOT NULL DEFAULT 1,
    unit_price  DECIMAL(10,2) NULL,
    notes       TEXT        NULL,

    CONSTRAINT pk_package_inquiry_services         PRIMARY KEY (item_id),
    CONSTRAINT fk_pis_inquiry                      FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_pis_service                      FOREIGN KEY (service_id) REFERENCES services(service_id)         ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_pis_inquiry                          (inquiry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS package_inquiry_status_history (
    history_id      VARCHAR(36) NOT NULL,
    inquiry_id      VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_package_inquiry_status_history    PRIMARY KEY (history_id),
    CONSTRAINT fk_pish_inquiry                      FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_pish_inquiry                          (inquiry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
