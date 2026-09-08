-- A scanner is bound to exactly one branch. That binding is what makes a stolen
-- badge useless at another location.
CREATE TABLE IF NOT EXISTS attendance_devices (
    device_id          VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NOT NULL,
    name               VARCHAR(150) NOT NULL,
    device_key         VARCHAR(100) NOT NULL,
    device_secret_hash VARCHAR(255) NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'active',
    last_seen_at       TIMESTAMP    NULL,
    provisioned_by     VARCHAR(36)  NULL,
    revoked_at         TIMESTAMP    NULL,
    revoked_by         VARCHAR(36)  NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_attendance_devices        PRIMARY KEY (device_id),
    CONSTRAINT uq_attendance_devices_key    UNIQUE KEY  (device_key),
    CONSTRAINT fk_attendance_devices_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_attendance_devices_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_attendance_devices_status CHECK (status IN ('active','revoked')),

    INDEX idx_attendance_devices_tenant     (tenant_id, status),
    INDEX idx_attendance_devices_branch     (tenant_id, branch_id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
