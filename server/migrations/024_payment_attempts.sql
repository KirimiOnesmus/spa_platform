CREATE TABLE payment_attempts (
    attempt_id VARCHAR(36) NOT NULL,
    payment_id VARCHAR(36) NOT NULL,
    tenant_id VARCHAR(36) NOT NULL,
    account_id VARCHAR(36) NOT NULL,

    provider ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,

    merchant_request_id VARCHAR(150) NULL,
    checkout_request_id VARCHAR(150) NULL,
    provider_request_id VARCHAR(150) NULL,

    status ENUM('pending','confirmed','failed','cancelled')
        NOT NULL DEFAULT 'pending',

    result_code VARCHAR(50) NULL,
    result_description VARCHAR(500) NULL,
    response_payload JSON NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_payment_attempts
        PRIMARY KEY (attempt_id),

    CONSTRAINT fk_payment_attempts_payment
        FOREIGN KEY (payment_id)
        REFERENCES payments(payment_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_payment_attempts_tenant
        FOREIGN KEY (tenant_id)
        REFERENCES tenants(tenant_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_payment_attempts_account
        FOREIGN KEY (account_id)
        REFERENCES payment_accounts(account_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    UNIQUE KEY uq_payment_attempt_checkout
        (provider, checkout_request_id),

    INDEX idx_payment_attempt_payment
        (payment_id),

    INDEX idx_payment_attempt_tenant
        (tenant_id, provider, status)

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;