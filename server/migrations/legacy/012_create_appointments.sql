CREATE TABLE IF NOT EXISTS appointments (
    appointment_id     VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    branch_id          VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    service_id         VARCHAR(36)   NOT NULL,
    staff_id           VARCHAR(36)   NULL,
    status             VARCHAR(20)   NOT NULL DEFAULT 'scheduled',
    scheduled_date     DATE          NOT NULL,
    scheduled_time     TIME          NOT NULL,
    duration_minutes   INT           NOT NULL,
    price              DECIMAL(10,2) NOT NULL,
    deposit_amount     DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    deposit_paid       TINYINT(1)    NOT NULL DEFAULT 0,
    notes              TEXT          NULL,
    internal_notes     TEXT          NULL,
    cancellation_reason TEXT         NULL,
    cancelled_by       VARCHAR(36)   NULL,
    cancelled_at       TIMESTAMP     NULL,
    completed_at       TIMESTAMP     NULL,
    reminder_sent      TINYINT(1)    NOT NULL DEFAULT 0,
    created_by         VARCHAR(36)   NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_appointments              PRIMARY KEY (appointment_id),
    CONSTRAINT fk_appointments_tenant       FOREIGN KEY (tenant_id)          REFERENCES tenants(tenant_id)           ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_branch       FOREIGN KEY (branch_id)          REFERENCES branches(branch_id)          ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_customer     FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_service      FOREIGN KEY (service_id)         REFERENCES services(service_id)         ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_staff        FOREIGN KEY (staff_id)           REFERENCES users(user_id)               ON DELETE SET NULL  ON UPDATE CASCADE,
    CONSTRAINT chk_appointments_status      CHECK (status IN ('scheduled','confirmed','in_progress','completed','cancelled','no_show')),

    INDEX idx_appointments_tenant           (tenant_id),
    INDEX idx_appointments_branch           (branch_id),
    INDEX idx_appointments_customer         (tenant_customer_id),
    INDEX idx_appointments_staff            (staff_id),
    INDEX idx_appointments_date             (branch_id, scheduled_date),
    INDEX idx_appointments_status           (tenant_id, status),
    INDEX idx_appointments_tenant_date      (tenant_id, scheduled_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appointment_status_history (
    history_id       VARCHAR(36) NOT NULL,
    appointment_id   VARCHAR(36) NOT NULL,
    previous_status  VARCHAR(20) NULL,
    new_status       VARCHAR(20) NOT NULL,
    changed_by       VARCHAR(36) NULL,
    reason           TEXT        NULL,
    created_at       TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_appointment_status_history    PRIMARY KEY (history_id),
    CONSTRAINT fk_ash_appointment               FOREIGN KEY (appointment_id) REFERENCES appointments(appointment_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_ash_appointment                   (appointment_id),
    INDEX idx_ash_created                       (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
