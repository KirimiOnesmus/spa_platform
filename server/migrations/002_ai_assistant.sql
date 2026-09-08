-- Hosted AI assistant: subscription plans drive whether the model drafts
-- replies. WhatsApp stays on existing per-tenant settings. Cost is tracked
-- per billing period.
-- MariaDB-safe: use DROP CONSTRAINT (not MySQL 8 DROP CHECK). DDL statements
-- below are idempotent because MariaDB commits ALTER/CREATE immediately.

CREATE TABLE IF NOT EXISTS subscription_plans (
    plan_id               VARCHAR(36)   NOT NULL,
    name                  VARCHAR(50)   NOT NULL,
    includes_ai_assistant TINYINT(1)    NOT NULL DEFAULT 0,
    price_monthly         DECIMAL(10,2) NULL,
    created_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_subscription_plans PRIMARY KEY (plan_id),
    CONSTRAINT uq_subscription_plans_name UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO subscription_plans (plan_id, name, includes_ai_assistant, price_monthly)
VALUES
  ('p1000000-0000-4000-8000-000000000001', 'starter', 0, 0.00),
  ('p1000000-0000-4000-8000-000000000002', 'professional', 1, 0.00),
  ('p1000000-0000-4000-8000-000000000003', 'enterprise', 1, 0.00)
ON DUPLICATE KEY UPDATE
  includes_ai_assistant = VALUES(includes_ai_assistant);

SET @plan_col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'tenants'
     AND COLUMN_NAME = 'plan_id'
);
SET @sql := IF(@plan_col = 0,
  'ALTER TABLE tenants ADD COLUMN plan_id VARCHAR(36) NULL AFTER subscription_plan',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @plan_fk := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'tenants'
     AND CONSTRAINT_NAME = 'fk_tenants_plan'
);
SET @sql := IF(@plan_fk = 0,
  'ALTER TABLE tenants ADD CONSTRAINT fk_tenants_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(plan_id) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE tenants t
   JOIN subscription_plans p ON p.name = t.subscription_plan
   SET t.plan_id = p.plan_id
 WHERE t.plan_id IS NULL;

CREATE TABLE IF NOT EXISTS tenant_ai_usage (
    tenant_id            VARCHAR(36)    NOT NULL,
    billing_period_start DATE           NOT NULL,
    cost_used_usd        DECIMAL(10,4)  NOT NULL DEFAULT 0.0000,
    quota_exceeded_at    TIMESTAMP      NULL,
    updated_at           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_ai_usage PRIMARY KEY (tenant_id),
    CONSTRAINT fk_tenant_ai_usage_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
      ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @chk_action := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'customer_action_tokens'
     AND CONSTRAINT_NAME = 'chk_cat_action_type'
);
SET @sql := IF(@chk_action > 0,
  'ALTER TABLE customer_action_tokens DROP CONSTRAINT chk_cat_action_type',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE customer_action_tokens
  ADD CONSTRAINT chk_cat_action_type CHECK (action_type IN (
    'booking_view','order_view','package_view','service_rating','product_rating','product_verify','checkout'
  ));

SET @chk_ref := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'customer_action_tokens'
     AND CONSTRAINT_NAME = 'chk_cat_reference_type'
);
SET @sql := IF(@chk_ref > 0,
  'ALTER TABLE customer_action_tokens DROP CONSTRAINT chk_cat_reference_type',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE customer_action_tokens
  ADD CONSTRAINT chk_cat_reference_type CHECK (reference_type IN (
    'appointment','order','package_inquiry','service','product','booking_hold','product_reservation'
  ));
