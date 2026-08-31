-- Package types and public images, appointment booking source, cash payments without an account.

ALTER TABLE services
  ADD COLUMN image_url TEXT NULL AFTER description;

ALTER TABLE catalogue_packages
  ADD COLUMN branch_id VARCHAR(36) NULL AFTER tenant_id,
  ADD COLUMN package_type VARCHAR(50) NOT NULL DEFAULT 'other' AFTER name,
  ADD COLUMN image_url TEXT NULL AFTER description,
  ADD INDEX idx_catalogue_packages_branch (tenant_id, branch_id),
  ADD CONSTRAINT fk_catalogue_packages_branch
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE appointments
  ADD COLUMN booking_source VARCHAR(20) NOT NULL DEFAULT 'online' AFTER notes;

ALTER TABLE payments DROP FOREIGN KEY fk_payments_account;
ALTER TABLE payments MODIFY account_id VARCHAR(36) NULL;
ALTER TABLE payments
  ADD CONSTRAINT fk_payments_account
    FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id)
    ON DELETE SET NULL ON UPDATE CASCADE;
