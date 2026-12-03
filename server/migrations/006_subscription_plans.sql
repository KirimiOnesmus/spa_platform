-- PostgreSQL replacement for the historical MySQL 002_ai_assistant.sql.
-- The migration runner intentionally skips that legacy file, so the current
-- schema needs its own PostgreSQL version of the plan table and tenant link.

CREATE TABLE IF NOT EXISTS subscription_plans (
  plan_id               VARCHAR(36) NOT NULL,
  name                  VARCHAR(50) NOT NULL,
  includes_ai_assistant SMALLINT NOT NULL DEFAULT 0,
  price_monthly         DECIMAL(10,2) NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_subscription_plans PRIMARY KEY (plan_id),
  CONSTRAINT uq_subscription_plans_name UNIQUE (name),
  CONSTRAINT chk_subscription_plans_ai CHECK (includes_ai_assistant IN (0, 1))
);

INSERT INTO subscription_plans (plan_id, name, includes_ai_assistant, price_monthly)
VALUES
  ('p1000000-0000-4000-8000-000000000001', 'starter', 0, 0.00),
  ('p1000000-0000-4000-8000-000000000002', 'professional', 1, 0.00),
  ('p1000000-0000-4000-8000-000000000003', 'enterprise', 1, 0.00)
ON CONFLICT (name) DO UPDATE
  SET includes_ai_assistant = EXCLUDED.includes_ai_assistant;

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS plan_id VARCHAR(36) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'fk_tenants_plan'
       AND conrelid = 'tenants'::regclass
  ) THEN
    ALTER TABLE tenants
      ADD CONSTRAINT fk_tenants_plan
      FOREIGN KEY (plan_id) REFERENCES subscription_plans(plan_id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END;
$$;

UPDATE tenants t
   SET plan_id = p.plan_id
  FROM subscription_plans p
 WHERE t.plan_id IS NULL
   AND LOWER(BTRIM(t.subscription_plan)) = p.name;
