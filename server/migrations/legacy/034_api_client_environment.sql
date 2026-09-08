ALTER TABLE tenant_api_clients
  ADD COLUMN environment VARCHAR(20) NOT NULL DEFAULT 'production' AFTER name;
