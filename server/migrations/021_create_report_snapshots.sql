CREATE TABLE IF NOT EXISTS report_snapshots (
    snapshot_id    VARCHAR(36)  NOT NULL,
    tenant_id      VARCHAR(36)  NOT NULL,
    report_type    VARCHAR(50)  NOT NULL,
    period_from    DATE         NOT NULL,
    period_to      DATE         NOT NULL,
    branch_id      VARCHAR(36)  NULL,
    granularity    VARCHAR(20)  NOT NULL DEFAULT 'daily',
    data           JSON         NOT NULL,
    generated_by   VARCHAR(36)  NULL,
    generated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_report_snapshots           PRIMARY KEY (snapshot_id),
    CONSTRAINT fk_report_snapshots_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_report_snapshots_gran     CHECK (granularity IN ('hourly','daily','weekly','monthly')),

    INDEX idx_report_snapshots_tenant        (tenant_id),
    INDEX idx_report_snapshots_type          (tenant_id, report_type, period_from, period_to),
    INDEX idx_report_snapshots_expires       (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
