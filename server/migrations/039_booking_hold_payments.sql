-- Phase B: bind M-Pesa STK attempts to booking holds, late-pay exceptions.

ALTER TABLE payments DROP CONSTRAINT chk_payments_ref_type;
ALTER TABLE payments
  ADD CONSTRAINT chk_payments_ref_type
    CHECK (reference_type IN ('appointment','order','package_inquiry','booking_hold'));

ALTER TABLE payments
  ADD COLUMN payer_phone VARCHAR(20) NULL AFTER tenant_customer_id;

ALTER TABLE payment_attempts
  ADD COLUMN payer_phone VARCHAR(20) NULL AFTER provider_request_id;

CREATE TABLE IF NOT EXISTS payment_exceptions (
    exception_id     VARCHAR(36)  NOT NULL,
    tenant_id        VARCHAR(36)  NOT NULL,
    payment_id       VARCHAR(36)  NOT NULL,
    hold_id          VARCHAR(36)  NULL,
    appointment_id   VARCHAR(36)  NULL,
    reason           VARCHAR(40)  NOT NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'open',
    notes            TEXT         NULL,
    resolved_by      VARCHAR(36)  NULL,
    resolved_at      DATETIME     NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_payment_exceptions          PRIMARY KEY (exception_id),
    CONSTRAINT fk_payment_exceptions_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_payment  FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_hold     FOREIGN KEY (hold_id) REFERENCES booking_holds(hold_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payment_exceptions_reason  CHECK (reason IN ('slot_taken','hold_cancelled','hold_unusable')),
    CONSTRAINT chk_payment_exceptions_status  CHECK (status IN ('open','resolved','refunded')),
    CONSTRAINT uq_payment_exceptions_payment  UNIQUE (payment_id),

    INDEX idx_payment_exceptions_tenant (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
