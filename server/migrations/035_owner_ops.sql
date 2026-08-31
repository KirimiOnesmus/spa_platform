-- Owner-side operations: staff profile, payment verification, catalogue
-- packages, review replies/testimonials, customer rewards, order history.

ALTER TABLE users
  ADD COLUMN job_title VARCHAR(150) NULL AFTER phone,
  ADD COLUMN photo_url TEXT NULL AFTER job_title;

ALTER TABLE payment_accounts
  ADD COLUMN verification_status VARCHAR(20) NOT NULL DEFAULT 'unverified' AFTER is_active;

UPDATE payment_accounts
   SET verification_status = 'verified'
 WHERE credentials_ref IS NOT NULL
   AND credentials_ref <> '';

ALTER TABLE ratings
  ADD COLUMN owner_response TEXT NULL AFTER comment,
  ADD COLUMN owner_responded_at TIMESTAMP NULL AFTER owner_response,
  ADD COLUMN published_as_testimonial TINYINT(1) NOT NULL DEFAULT 0 AFTER owner_responded_at;

ALTER TABLE promotions
  ADD COLUMN tenant_customer_id VARCHAR(36) NULL AFTER branch_id,
  ADD INDEX idx_promotions_customer (tenant_customer_id),
  ADD CONSTRAINT fk_promotions_customer
    FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE branches
  ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active;

CREATE TABLE IF NOT EXISTS catalogue_packages (
    package_id        VARCHAR(36)    NOT NULL,
    tenant_id         VARCHAR(36)    NOT NULL,
    name              VARCHAR(150)   NOT NULL,
    description       TEXT           NULL,
    price             DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    duration_minutes  INT            NULL,
    is_active         TINYINT(1)     NOT NULL DEFAULT 1,
    is_public         TINYINT(1)     NOT NULL DEFAULT 1,
    display_order     INT            NOT NULL DEFAULT 0,
    created_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_catalogue_packages        PRIMARY KEY (package_id),
    CONSTRAINT fk_catalogue_packages_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_catalogue_packages_tenant     (tenant_id),
    INDEX idx_catalogue_packages_public     (tenant_id, is_public, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS catalogue_package_items (
    item_id     VARCHAR(36) NOT NULL,
    package_id  VARCHAR(36) NOT NULL,
    service_id  VARCHAR(36) NOT NULL,
    quantity    INT         NOT NULL DEFAULT 1,

    CONSTRAINT pk_catalogue_package_items        PRIMARY KEY (item_id),
    CONSTRAINT uq_catalogue_package_items_pair   UNIQUE KEY (package_id, service_id),
    CONSTRAINT fk_cpi_package                    FOREIGN KEY (package_id) REFERENCES catalogue_packages(package_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cpi_service                    FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_cpi_package                        (package_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
    history_id      VARCHAR(36) NOT NULL,
    order_id        VARCHAR(36) NOT NULL,
    previous_status VARCHAR(30) NULL,
    new_status      VARCHAR(30) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_order_status_history     PRIMARY KEY (history_id),
    CONSTRAINT fk_osh_order                FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_osh_order                    (order_id),
    INDEX idx_osh_created                  (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
