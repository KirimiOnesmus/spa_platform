-- Phase 11: temporary product reservations. On-hand stock stays in inventory;
-- available quantity subtracts active unexpired reservations.

CREATE TABLE IF NOT EXISTS product_reservations (
    reservation_id       VARCHAR(36)  NOT NULL,
    tenant_id            VARCHAR(36)  NOT NULL,
    product_id           VARCHAR(36)  NOT NULL,
    branch_id            VARCHAR(36)  NULL,
    tenant_customer_id   VARCHAR(36)  NULL,
    conversation_id      VARCHAR(36)  NULL,
    quantity             INT          NOT NULL DEFAULT 1,
    status               VARCHAR(20)  NOT NULL DEFAULT 'active',
    expires_at           DATETIME     NOT NULL,
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_product_reservations        PRIMARY KEY (reservation_id),
    CONSTRAINT fk_pres_tenant                 FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_product                FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_branch                 FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_customer               FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_conversation           FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_pres_status                CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_pres_qty                   CHECK (quantity > 0),

    INDEX idx_pres_tenant_product (tenant_id, product_id, status, expires_at),
    INDEX idx_pres_expiry (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE customer_conversations
  DROP CONSTRAINT chk_cc_workflow_state;

ALTER TABLE customer_conversations
  ADD CONSTRAINT chk_cc_workflow_state
    CHECK (workflow_state IN (
      'NEW','DISCOVERY','SERVICE_SELECTED','BRANCH_SELECTED','TIME_SELECTED',
      'HOLD_CREATED','PAYMENT_PENDING','PAYMENT_CONFIRMED','BOOKING_CONFIRMED',
      'PRODUCT_SELECTED','PRODUCT_RESERVED','ORDER_LOOKUP',
      'HANDOFF','CLOSED'
    ));
