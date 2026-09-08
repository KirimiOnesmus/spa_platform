CREATE TABLE IF NOT EXISTS user_branch_assignments (
    assignment_id VARCHAR(36) NOT NULL,
    user_id       VARCHAR(36) NOT NULL,
    tenant_id     VARCHAR(36) NOT NULL,
    branch_id     VARCHAR(36) NOT NULL,
    assigned_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by   VARCHAR(36) NULL,

    CONSTRAINT pk_user_branch_assignments      PRIMARY KEY (assignment_id),
    CONSTRAINT uq_user_branch_assignments_pair UNIQUE KEY  (user_id, branch_id),
    CONSTRAINT fk_uba_user                     FOREIGN KEY (user_id)   REFERENCES users(user_id)     ON DELETE CASCADE  ON UPDATE CASCADE,
    CONSTRAINT fk_uba_tenant                   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_uba_branch                   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_uba_user         (user_id),
    INDEX idx_uba_tenant       (tenant_id),
    INDEX idx_uba_branch       (branch_id),
    INDEX idx_uba_tenant_branch (tenant_id, branch_id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
