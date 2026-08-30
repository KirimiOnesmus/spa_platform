-- API clients were provisioned with a key/secret but nothing authenticated them and
-- there was no scope storage, despite the admin UI presenting a scope picker.
ALTER TABLE tenant_api_clients
  ADD COLUMN scopes JSON NULL AFTER allowed_origins,
  ADD COLUMN revoked_at TIMESTAMP NULL AFTER is_active;

CREATE INDEX idx_tenant_api_clients_active ON tenant_api_clients (is_active, tenant_id);
