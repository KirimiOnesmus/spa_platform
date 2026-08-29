CREATE TABLE IF NOT EXISTS promotions (
    promotion_id     VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    branch_id        VARCHAR(36)   NULL,
    name             VARCHAR(150)  NOT NULL,
    description      TEXT          NULL,
    promo_code       VARCHAR(50)   NULL,
    discount_type    VARCHAR(20)   NOT NULL,
    discount_value   DECIMAL(10,2) NOT NULL,
    min_order_amount DECIMAL(10,2) NULL,
    max_discount_cap DECIMAL(10,2) NULL,
    usage_limit      INT           NULL,
    usage_count      INT           NOT NULL DEFAULT 0,
    per_customer_limit INT         NULL,
    applies_to       VARCHAR(20)   NOT NULL DEFAULT 'all',
    valid_from       DATETIME      NOT NULL,
    valid_to         DATETIME      NOT NULL,
    is_active        TINYINT(1)    NOT NULL DEFAULT 1,
    created_by       VARCHAR(36)   NULL,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_promotions             PRIMARY KEY (promotion_id),
    CONSTRAINT uq_promotions_code        UNIQUE KEY  (tenant_id, promo_code),
    CONSTRAINT fk_promotions_tenant      FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotions_branch      FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT chk_promotions_disc_type  CHECK (discount_type IN ('percentage','fixed','free_service')),
    CONSTRAINT chk_promotions_applies    CHECK (applies_to    IN ('all','services','products','appointments','orders')),

    INDEX idx_promotions_tenant          (tenant_id),
    INDEX idx_promotions_code            (tenant_id, promo_code),
    INDEX idx_promotions_active          (tenant_id, is_active, valid_from, valid_to)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotion_service_rules (
    rule_id       VARCHAR(36) NOT NULL,
    promotion_id  VARCHAR(36) NOT NULL,
    service_id    VARCHAR(36) NOT NULL,

    CONSTRAINT pk_promotion_service_rules         PRIMARY KEY (rule_id),
    CONSTRAINT uq_promotion_service_rules_pair    UNIQUE KEY  (promotion_id, service_id),
    CONSTRAINT fk_psr_promotion                   FOREIGN KEY (promotion_id) REFERENCES promotions(promotion_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_psr_service                     FOREIGN KEY (service_id)  REFERENCES services(service_id)   ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_psr_promotion                       (promotion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotion_usage (
    usage_id          VARCHAR(36)   NOT NULL,
    promotion_id      VARCHAR(36)   NOT NULL,
    tenant_id         VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)  NOT NULL,
    reference_type    VARCHAR(20)   NOT NULL,
    reference_id      VARCHAR(36)   NOT NULL,
    discount_applied  DECIMAL(10,2) NOT NULL,
    used_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_promotion_usage              PRIMARY KEY (usage_id),
    CONSTRAINT fk_promotion_usage_promotion    FOREIGN KEY (promotion_id)      REFERENCES promotions(promotion_id)               ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_tenant       FOREIGN KEY (tenant_id)         REFERENCES tenants(tenant_id)                    ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_customer     FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_promotion_usage_promotion        (promotion_id),
    INDEX idx_promotion_usage_customer         (tenant_customer_id),
    INDEX idx_promotion_usage_reference        (reference_type, reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
