CREATE TABLE IF NOT EXISTS branches (
    branch_id                 VARCHAR(36)  NOT NULL,
    tenant_id                 VARCHAR(36)  NOT NULL,
    name                      VARCHAR(150) NOT NULL,
    location_type             VARCHAR(20)  NOT NULL DEFAULT 'branch',
    address                   VARCHAR(255) NULL,
    phone                     VARCHAR(20)  NULL,
    email                     VARCHAR(150) NULL,
    timezone                  VARCHAR(50)  NOT NULL DEFAULT 'Africa/Nairobi',
    min_advance_notice_hours  INT          NOT NULL DEFAULT 2,
    max_advance_booking_days  INT          NOT NULL DEFAULT 90,
    cancellation_window_hours INT          NOT NULL DEFAULT 24,
    is_active                 TINYINT(1)   NOT NULL DEFAULT 1,
    created_at                TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_branches           PRIMARY KEY (branch_id),
    CONSTRAINT fk_branches_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_branch_type       CHECK (location_type IN ('branch','warehouse')),

    INDEX idx_branches_tenant        (tenant_id),
    INDEX idx_branches_tenant_active (tenant_id, is_active)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
