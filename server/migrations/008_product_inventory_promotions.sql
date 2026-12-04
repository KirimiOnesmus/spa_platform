-- Product gallery and branch level stock, while keeping inventory.quantity as
-- the tenant-wide available total used by existing catalogue/order flows.
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT NULL;

CREATE TABLE IF NOT EXISTS product_images (
  image_id      VARCHAR(36) NOT NULL PRIMARY KEY,
  tenant_id     VARCHAR(36) NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  product_id    VARCHAR(36) NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  image_url     TEXT NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_product_images_order UNIQUE (product_id, display_order)
);
CREATE INDEX IF NOT EXISTS idx_product_images_tenant_product ON product_images (tenant_id, product_id, display_order);

CREATE TABLE IF NOT EXISTS branch_inventory (
  branch_inventory_id VARCHAR(36) NOT NULL PRIMARY KEY,
  tenant_id           VARCHAR(36) NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id           VARCHAR(36) NULL REFERENCES branches(branch_id) ON DELETE CASCADE,
  product_id          VARCHAR(36) NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  quantity            INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  low_stock_threshold INT NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_branch_inventory_product_branch
  ON branch_inventory (tenant_id, product_id, branch_id) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_branch_inventory_product_warehouse
  ON branch_inventory (tenant_id, product_id) WHERE branch_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_branch_inventory_branch_low
  ON branch_inventory (tenant_id, branch_id, quantity, low_stock_threshold);

ALTER TABLE inventory ALTER COLUMN low_stock_threshold SET DEFAULT 10;
UPDATE inventory SET low_stock_threshold = 10 WHERE low_stock_threshold = 5;

-- Existing stock is carried by the tenant's main branch when one exists.
INSERT INTO branch_inventory
  (branch_inventory_id, tenant_id, branch_id, product_id, quantity, low_stock_threshold)
SELECT gen_random_uuid()::text, i.tenant_id,
       (SELECT b.branch_id FROM branches b WHERE b.tenant_id = i.tenant_id AND b.location_type = 'main' ORDER BY b.created_at LIMIT 1),
       i.product_id, i.quantity, 10
  FROM inventory i
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS promotion_product_rules (
  rule_id      VARCHAR(36) NOT NULL PRIMARY KEY,
  promotion_id VARCHAR(36) NOT NULL REFERENCES promotions(promotion_id) ON DELETE CASCADE,
  product_id   VARCHAR(36) NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  CONSTRAINT uq_promotion_product_rules_pair UNIQUE (promotion_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_promotion_product_rules_product ON promotion_product_rules (product_id, promotion_id);
