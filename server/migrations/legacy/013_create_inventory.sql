CREATE TABLE IF NOT EXISTS product_categories (
    category_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    name          VARCHAR(150) NOT NULL,
    description   TEXT         NULL,
    display_order INT          NOT NULL DEFAULT 0,
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_product_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_product_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_product_categories_tenant     (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
    product_id        VARCHAR(36)   NOT NULL,
    tenant_id         VARCHAR(36)   NOT NULL,
    category_id       VARCHAR(36)   NULL,
    name              VARCHAR(150)  NOT NULL,
    sku               VARCHAR(100)  NULL,
    description       TEXT          NULL,
    unit_price        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    is_serialized     TINYINT(1)    NOT NULL DEFAULT 0,
    is_active         TINYINT(1)    NOT NULL DEFAULT 1,
    created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_products              PRIMARY KEY (product_id),
    CONSTRAINT fk_products_tenant       FOREIGN KEY (tenant_id)   REFERENCES tenants(tenant_id)           ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_products_category     FOREIGN KEY (category_id) REFERENCES product_categories(category_id) ON DELETE SET NULL  ON UPDATE CASCADE,

    INDEX idx_products_tenant           (tenant_id),
    INDEX idx_products_sku              (tenant_id, sku),
    INDEX idx_products_active           (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory (
    inventory_id  VARCHAR(36) NOT NULL,
    tenant_id     VARCHAR(36) NOT NULL,
    product_id    VARCHAR(36) NOT NULL,
    quantity      INT         NOT NULL DEFAULT 0,
    low_stock_threshold INT   NOT NULL DEFAULT 5,
    updated_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_inventory           PRIMARY KEY (inventory_id),
    CONSTRAINT uq_inventory_product   UNIQUE KEY  (tenant_id, product_id),
    CONSTRAINT fk_inventory_tenant    FOREIGN KEY (tenant_id)  REFERENCES tenants(tenant_id)   ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_inventory_product   FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_inventory_qty      CHECK (quantity >= 0),

    INDEX idx_inventory_tenant        (tenant_id),
    INDEX idx_inventory_product       (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
    movement_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    product_id    VARCHAR(36)  NOT NULL,
    branch_id     VARCHAR(36)  NULL,
    movement_type VARCHAR(30)  NOT NULL,
    quantity      INT          NOT NULL,
    quantity_before INT        NOT NULL,
    quantity_after  INT        NOT NULL,
    reference_type VARCHAR(50) NULL,
    reference_id   VARCHAR(36) NULL,
    notes          TEXT        NULL,
    created_by     VARCHAR(36) NULL,
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_stock_movements           PRIMARY KEY (movement_id),
    CONSTRAINT fk_stock_movements_tenant    FOREIGN KEY (tenant_id)  REFERENCES tenants(tenant_id)   ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_product   FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_branch    FOREIGN KEY (branch_id)  REFERENCES branches(branch_id)  ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT chk_stock_movement_type      CHECK (movement_type IN ('purchase','sale','adjustment','transfer_in','transfer_out','return','write_off')),

    INDEX idx_stock_movements_tenant        (tenant_id),
    INDEX idx_stock_movements_product       (product_id),
    INDEX idx_stock_movements_branch        (branch_id),
    INDEX idx_stock_movements_created       (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfers (
    transfer_id       VARCHAR(36) NOT NULL,
    tenant_id         VARCHAR(36) NOT NULL,
    from_branch_id    VARCHAR(36) NULL,
    to_branch_id      VARCHAR(36) NOT NULL,
    status            VARCHAR(30) NOT NULL DEFAULT 'draft',
    notes             TEXT        NULL,
    dispatched_at     TIMESTAMP   NULL,
    dispatched_by     VARCHAR(36) NULL,
    received_at       TIMESTAMP   NULL,
    received_by       VARCHAR(36) NULL,
    created_by        VARCHAR(36) NULL,
    created_at        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_stock_transfers           PRIMARY KEY (transfer_id),
    CONSTRAINT fk_stock_transfers_tenant    FOREIGN KEY (tenant_id)      REFERENCES tenants(tenant_id)   ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_from      FOREIGN KEY (from_branch_id) REFERENCES branches(branch_id)  ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_to        FOREIGN KEY (to_branch_id)   REFERENCES branches(branch_id)  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_stock_transfer_status    CHECK (status IN ('draft','dispatched','partially_received','received','discrepancy_flagged','closed')),

    INDEX idx_stock_transfers_tenant        (tenant_id),
    INDEX idx_stock_transfers_from          (from_branch_id),
    INDEX idx_stock_transfers_to            (to_branch_id),
    INDEX idx_stock_transfers_status        (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    item_id       VARCHAR(36) NOT NULL,
    transfer_id   VARCHAR(36) NOT NULL,
    product_id    VARCHAR(36) NOT NULL,
    quantity_sent INT         NOT NULL,
    quantity_received INT     NULL,
    notes         TEXT        NULL,

    CONSTRAINT pk_stock_transfer_items          PRIMARY KEY (item_id),
    CONSTRAINT fk_stock_transfer_items_transfer FOREIGN KEY (transfer_id) REFERENCES stock_transfers(transfer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfer_items_product  FOREIGN KEY (product_id)  REFERENCES products(product_id)        ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_stock_transfer_items_transfer     (transfer_id),
    INDEX idx_stock_transfer_items_product      (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
