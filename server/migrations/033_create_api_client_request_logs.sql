CREATE TABLE IF NOT EXISTS api_client_request_logs (
    log_id          VARCHAR(36)  NOT NULL,
    client_id       VARCHAR(36)  NULL,
    tenant_id       VARCHAR(36)  NULL,
    client_key      VARCHAR(100) NULL,
    method          VARCHAR(10)  NOT NULL,
    path            VARCHAR(255) NOT NULL,
    query_string    VARCHAR(500) NULL,
    status_code     SMALLINT     NOT NULL,
    duration_ms     INT          NOT NULL DEFAULT 0,
    outcome         VARCHAR(32)  NOT NULL,
    error_code      VARCHAR(64)  NULL,
    error_message   VARCHAR(500) NULL,
    missing_scopes  JSON         NULL,
    ip_address      VARCHAR(45)  NULL,
    user_agent      VARCHAR(500) NULL,
    origin          VARCHAR(255) NULL,
    request_id      VARCHAR(36)  NULL,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_api_client_request_logs PRIMARY KEY (log_id),
    CONSTRAINT chk_api_client_request_outcome
      CHECK (outcome IN ('success', 'auth_failed', 'forbidden', 'not_found', 'client_error', 'error')),
    CONSTRAINT fk_api_client_request_logs_client
      FOREIGN KEY (client_id) REFERENCES tenant_api_clients (client_id)
      ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_api_client_request_logs_tenant
      FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id)
      ON DELETE SET NULL ON UPDATE CASCADE,

    INDEX idx_api_client_logs_created (created_at),
    INDEX idx_api_client_logs_client_created (client_id, created_at),
    INDEX idx_api_client_logs_tenant_created (tenant_id, created_at),
    INDEX idx_api_client_logs_outcome (outcome, created_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
