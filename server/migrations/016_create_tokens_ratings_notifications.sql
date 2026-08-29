CREATE TABLE IF NOT EXISTS customer_action_tokens (
    token_id          VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NOT NULL,
    tenant_customer_id VARCHAR(36) NOT NULL,
    token_hash        VARCHAR(255) NOT NULL,
    action_type       VARCHAR(30)  NOT NULL,
    reference_type    VARCHAR(30)  NOT NULL,
    reference_id      VARCHAR(36)  NOT NULL,
    expires_at        TIMESTAMP    NOT NULL,
    used_at           TIMESTAMP    NULL,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_customer_action_tokens          PRIMARY KEY (token_id),
    CONSTRAINT uq_customer_action_tokens_hash     UNIQUE KEY  (token_hash),
    CONSTRAINT fk_cat_tenant                      FOREIGN KEY (tenant_id)          REFERENCES tenants(tenant_id)                ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_cat_customer                    FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_cat_action_type                CHECK (action_type  IN ('booking_view','order_view','package_view','service_rating','product_rating','product_verify')),
    CONSTRAINT chk_cat_reference_type             CHECK (reference_type IN ('appointment','order','package_inquiry','service','product')),

    INDEX idx_cat_tenant                          (tenant_id),
    INDEX idx_cat_customer                        (tenant_customer_id),
    INDEX idx_cat_reference                       (reference_type, reference_id),
    INDEX idx_cat_expires                         (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ratings (
    rating_id          VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    rating_type        VARCHAR(20)   NOT NULL,
    reference_id       VARCHAR(36)   NOT NULL,
    score              TINYINT       NOT NULL,
    comment            TEXT          NULL,
    is_verified        TINYINT(1)    NOT NULL DEFAULT 0,
    token_id           VARCHAR(36)   NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_ratings               PRIMARY KEY (rating_id),
    CONSTRAINT fk_ratings_tenant        FOREIGN KEY (tenant_id)          REFERENCES tenants(tenant_id)                ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ratings_customer      FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_ratings_score        CHECK (score BETWEEN 1 AND 5),
    CONSTRAINT chk_ratings_type         CHECK (rating_type IN ('service','product')),

    INDEX idx_ratings_tenant            (tenant_id),
    INDEX idx_ratings_reference         (rating_type, reference_id),
    INDEX idx_ratings_customer          (tenant_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    notification_id   VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NULL,
    recipient_type    VARCHAR(20)  NOT NULL,
    recipient_id      VARCHAR(36)  NOT NULL,
    channel           VARCHAR(20)  NOT NULL,
    template_key      VARCHAR(100) NOT NULL,
    payload           JSON         NOT NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'pending',
    sent_at           TIMESTAMP    NULL,
    failure_reason    TEXT         NULL,
    retry_count       INT          NOT NULL DEFAULT 0,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_notifications              PRIMARY KEY (notification_id),
    CONSTRAINT chk_notifications_channel     CHECK (channel        IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notifications_status      CHECK (status         IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notifications_recipient   CHECK (recipient_type IN ('customer','user')),

    INDEX idx_notifications_tenant           (tenant_id),
    INDEX idx_notifications_recipient        (recipient_type, recipient_id),
    INDEX idx_notifications_status           (status),
    INDEX idx_notifications_created          (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
