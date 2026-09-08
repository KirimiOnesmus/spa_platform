CREATE TABLE IF NOT EXISTS audit_logs (
    audit_id       VARCHAR(36)  NOT NULL,
    actor_id       VARCHAR(36)  NULL,
    actor_role     VARCHAR(50)  NULL,
    tenant_id      VARCHAR(36)  NULL,
    branch_id      VARCHAR(36)  NULL,
    action         VARCHAR(100) NOT NULL,
    target_type    VARCHAR(100) NULL,
    target_id      VARCHAR(36)  NULL,
    changes        JSON         NULL,
    ip_address     VARCHAR(45)  NULL,
    user_agent     VARCHAR(500) NULL,
    request_id     VARCHAR(36)  NULL,
    status         VARCHAR(10)  NOT NULL DEFAULT 'success',
    failure_reason VARCHAR(500) NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_audit_logs         PRIMARY KEY (audit_id),
    CONSTRAINT chk_audit_status      CHECK (status IN ('success','failure')),

    INDEX idx_audit_actor            (actor_id),
    INDEX idx_audit_tenant           (tenant_id),
    INDEX idx_audit_action           (action),
    INDEX idx_audit_target           (target_type, target_id),
    INDEX idx_audit_created          (created_at),
    INDEX idx_audit_tenant_created   (tenant_id, created_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
