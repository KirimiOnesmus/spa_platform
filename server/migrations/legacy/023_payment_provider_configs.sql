CREATE TABLE payment_provider_configs (
  provider_config_id VARCHAR(36) PRIMARY KEY,
  provider ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,
  environment ENUM('sandbox','production') NOT NULL DEFAULT 'sandbox',
  status ENUM('active','inactive') NOT NULL DEFAULT 'inactive',
  credentials_ref TEXT NULL,
  webhook_secret_ref TEXT NULL,
  callback_path VARCHAR(255) NOT NULL,
  last_test_status ENUM('never','success','failed','not_supported') NOT NULL DEFAULT 'never',
  last_tested_at DATETIME NULL,
  last_test_message VARCHAR(500) NULL,
  created_by VARCHAR(36) NULL,
  updated_by VARCHAR(36) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payment_provider_environment (provider, environment),
  INDEX idx_payment_provider_status (provider, status),
  INDEX idx_payment_provider_tested (last_test_status, last_tested_at)
);
