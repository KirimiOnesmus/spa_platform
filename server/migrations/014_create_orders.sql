CREATE TABLE IF NOT EXISTS orders (
    order_id           VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    branch_id          VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    status             VARCHAR(30)   NOT NULL DEFAULT 'pending_payment',
    order_type         VARCHAR(20)   NOT NULL DEFAULT 'retail',
    subtotal           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    discount_amount    DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_amount       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    amount_paid        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    notes              TEXT          NULL,
    delivery_address   TEXT          NULL,
    dispatched_at      TIMESTAMP     NULL,
    dispatched_by      VARCHAR(36)   NULL,
    completed_at       TIMESTAMP     NULL,
    cancelled_at       TIMESTAMP     NULL,
    cancellation_reason TEXT         NULL,
    created_by         VARCHAR(36)   NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_orders              PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_tenant       FOREIGN KEY (tenant_id)          REFERENCES tenants(tenant_id)                ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_branch       FOREIGN KEY (branch_id)          REFERENCES branches(branch_id)               ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_customer     FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_orders_status      CHECK (status IN ('pending_payment','confirmed','preparing','ready_for_pickup','out_for_delivery','completed','cancelled','refunded')),
    CONSTRAINT chk_orders_type        CHECK (order_type IN ('retail','delivery')),

    INDEX idx_orders_tenant           (tenant_id),
    INDEX idx_orders_branch           (branch_id),
    INDEX idx_orders_customer         (tenant_customer_id),
    INDEX idx_orders_status           (tenant_id, status),
    INDEX idx_orders_created          (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
    item_id      VARCHAR(36)   NOT NULL,
    order_id     VARCHAR(36)   NOT NULL,
    product_id   VARCHAR(36)   NOT NULL,
    quantity     INT           NOT NULL,
    unit_price   DECIMAL(10,2) NOT NULL,
    total_price  DECIMAL(10,2) NOT NULL,
    created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_order_items            PRIMARY KEY (item_id),
    CONSTRAINT fk_order_items_order      FOREIGN KEY (order_id)   REFERENCES orders(order_id)     ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_order_items_product    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_order_items_qty       CHECK (quantity > 0),

    INDEX idx_order_items_order          (order_id),
    INDEX idx_order_items_product        (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
