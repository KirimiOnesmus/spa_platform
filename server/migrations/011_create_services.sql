CREATE TABLE IF NOT EXISTS service_categories (
    category_id  VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NOT NULL,
    name         VARCHAR(150) NOT NULL,
    description  TEXT         NULL,
    display_order INT         NOT NULL DEFAULT 0,
    is_active    TINYINT(1)   NOT NULL DEFAULT 1,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_service_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_service_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_service_categories_tenant     (tenant_id),
    INDEX idx_service_categories_active     (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
    service_id       VARCHAR(36)    NOT NULL,
    tenant_id        VARCHAR(36)    NOT NULL,
    category_id      VARCHAR(36)    NULL,
    name             VARCHAR(150)   NOT NULL,
    description      TEXT           NULL,
    duration_minutes INT            NOT NULL DEFAULT 60,
    base_price       DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    deposit_required TINYINT(1)     NOT NULL DEFAULT 0,
    deposit_amount   DECIMAL(10,2)  NULL,
    is_active        TINYINT(1)     NOT NULL DEFAULT 1,
    display_order    INT            NOT NULL DEFAULT 0,
    created_at       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_services             PRIMARY KEY (service_id),
    CONSTRAINT fk_services_tenant      FOREIGN KEY (tenant_id)   REFERENCES tenants(tenant_id)             ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_services_category    FOREIGN KEY (category_id) REFERENCES service_categories(category_id) ON DELETE SET NULL  ON UPDATE CASCADE,

    INDEX idx_services_tenant          (tenant_id),
    INDEX idx_services_category        (category_id),
    INDEX idx_services_tenant_active   (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branch_services (
    branch_service_id VARCHAR(36)   NOT NULL,
    branch_id         VARCHAR(36)   NOT NULL,
    tenant_id         VARCHAR(36)   NOT NULL,
    service_id        VARCHAR(36)   NOT NULL,
    custom_price      DECIMAL(10,2) NULL,
    custom_duration   INT           NULL,
    is_available      TINYINT(1)    NOT NULL DEFAULT 1,
    created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_branch_services           PRIMARY KEY (branch_service_id),
    CONSTRAINT uq_branch_services_pair      UNIQUE KEY  (branch_id, service_id),
    CONSTRAINT fk_branch_services_branch    FOREIGN KEY (branch_id)  REFERENCES branches(branch_id)  ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_tenant    FOREIGN KEY (tenant_id)  REFERENCES tenants(tenant_id)   ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_service   FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE  ON UPDATE CASCADE,

    INDEX idx_branch_services_branch        (branch_id),
    INDEX idx_branch_services_tenant        (tenant_id),
    INDEX idx_branch_services_service       (service_id),
    INDEX idx_branch_services_available     (branch_id, is_available)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_services (
    staff_service_id VARCHAR(36) NOT NULL,
    user_id          VARCHAR(36) NOT NULL,
    service_id       VARCHAR(36) NOT NULL,
    tenant_id        VARCHAR(36) NOT NULL,
    created_at       TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_staff_services          PRIMARY KEY (staff_service_id),
    CONSTRAINT uq_staff_services_pair     UNIQUE KEY  (user_id, service_id),
    CONSTRAINT fk_staff_services_user     FOREIGN KEY (user_id)    REFERENCES users(user_id)       ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_service  FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_tenant   FOREIGN KEY (tenant_id)  REFERENCES tenants(tenant_id)   ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_staff_services_user         (user_id),
    INDEX idx_staff_services_service      (service_id),
    INDEX idx_staff_services_tenant       (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
