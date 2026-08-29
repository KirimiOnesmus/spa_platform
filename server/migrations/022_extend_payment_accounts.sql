ALTER TABLE payment_accounts
  ADD COLUMN branch_id VARCHAR(36) NULL AFTER tenant_id,
  ADD COLUMN merchant_reference VARCHAR(150) NULL AFTER account_name,
  ADD COLUMN is_default TINYINT(1) NOT NULL DEFAULT 0 AFTER credentials_ref,
  ADD INDEX idx_payment_accounts_branch (tenant_id, branch_id),
  ADD INDEX idx_payment_accounts_default (tenant_id, is_default),
  ADD CONSTRAINT fk_payment_accounts_branch
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE;
