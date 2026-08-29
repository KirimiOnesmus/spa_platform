CREATE TABLE IF NOT EXISTS payment_accounts (
    account_id       VARCHAR(36)  NOT NULL,
    tenant_id        VARCHAR(36)  NOT NULL,
    provider         VARCHAR(20)  NOT NULL,
    account_name     VARCHAR(150) NOT NULL,
    credentials_ref  TEXT         NOT NULL,
    is_active        TINYINT(1)   NOT NULL DEFAULT 1,
    created_by       VARCHAR(36)  NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_payment_accounts           PRIMARY KEY (account_id),
    CONSTRAINT fk_payment_accounts_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_payment_accounts_provider CHECK (provider IN ('mpesa','kcb','equity','im_bank','cash')),

    INDEX idx_payment_accounts_tenant        (tenant_id),
    INDEX idx_payment_accounts_active        (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
    payment_id       VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    branch_id        VARCHAR(36)   NULL,
    account_id       VARCHAR(36)   NOT NULL,
    reference_type   VARCHAR(30)   NOT NULL,
    reference_id     VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36) NULL,
    amount           DECIMAL(10,2) NOT NULL,
    currency         VARCHAR(3)    NOT NULL DEFAULT 'KES',
    payment_method   VARCHAR(20)   NOT NULL,
    payment_purpose  VARCHAR(20)   NOT NULL DEFAULT 'full',
    status           VARCHAR(20)   NOT NULL DEFAULT 'pending',
    gateway_ref      VARCHAR(255)  NULL,
    gateway_response JSON          NULL,
    confirmed_at     TIMESTAMP     NULL,
    confirmed_by     VARCHAR(36)   NULL,
    refunded_at      TIMESTAMP     NULL,
    refund_reason    TEXT          NULL,
    notes            TEXT          NULL,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_payments               PRIMARY KEY (payment_id),
    CONSTRAINT fk_payments_tenant        FOREIGN KEY (tenant_id)  REFERENCES tenants(tenant_id)  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_branch        FOREIGN KEY (branch_id)  REFERENCES branches(branch_id) ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT fk_payments_account       FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_payments_method       CHECK (payment_method  IN ('mpesa','kcb','equity','im_bank','cash')),
    CONSTRAINT chk_payments_purpose      CHECK (payment_purpose IN ('full','deposit','balance')),
    CONSTRAINT chk_payments_status       CHECK (status          IN ('pending','confirmed','refunded','partial_refund','failed')),
    CONSTRAINT chk_payments_ref_type     CHECK (reference_type  IN ('appointment','order','package_inquiry')),

    INDEX idx_payments_tenant            (tenant_id),
    INDEX idx_payments_reference         (reference_type, reference_id),
    INDEX idx_payments_customer          (tenant_customer_id),
    INDEX idx_payments_status            (tenant_id, status),
    INDEX idx_payments_gateway_ref       (gateway_ref),
    INDEX idx_payments_created           (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
