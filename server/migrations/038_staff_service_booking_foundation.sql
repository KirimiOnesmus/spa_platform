-- Phase A: staff-service qualifications, weekly hours, time off, booking holds.

DELETE FROM staff_services;

ALTER TABLE staff_services DROP INDEX uq_staff_services_pair;

ALTER TABLE staff_services
  ADD COLUMN branch_id VARCHAR(36) NOT NULL AFTER tenant_id,
  ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active' AFTER service_id,
  ADD COLUMN duration_override_minutes INT NULL AFTER status,
  ADD COLUMN price_override_kes DECIMAL(12,2) NULL AFTER duration_override_minutes,
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD CONSTRAINT uq_staff_services_assignment UNIQUE (tenant_id, branch_id, user_id, service_id),
  ADD CONSTRAINT fk_staff_services_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT chk_staff_services_status CHECK (status IN ('active','inactive')),
  ADD INDEX idx_staff_services_lookup (tenant_id, branch_id, service_id, status);

CREATE TABLE IF NOT EXISTS staff_schedules (
    schedule_id  VARCHAR(36) NOT NULL,
    tenant_id    VARCHAR(36) NOT NULL,
    branch_id    VARCHAR(36) NOT NULL,
    user_id      VARCHAR(36) NOT NULL,
    weekday      TINYINT     NOT NULL,
    start_time   TIME        NOT NULL,
    end_time     TIME        NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_staff_schedules        PRIMARY KEY (schedule_id),
    CONSTRAINT uq_staff_schedules_slot   UNIQUE (tenant_id, branch_id, user_id, weekday, start_time),
    CONSTRAINT fk_staff_schedules_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_user   FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_schedules_day   CHECK (weekday BETWEEN 0 AND 6),
    CONSTRAINT chk_staff_schedules_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_staff_schedules_span  CHECK (end_time > start_time),

    INDEX idx_staff_schedules_staff (tenant_id, user_id, branch_id, weekday, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_time_off (
    time_off_id  VARCHAR(36) NOT NULL,
    tenant_id    VARCHAR(36) NOT NULL,
    user_id      VARCHAR(36) NOT NULL,
    branch_id    VARCHAR(36) NULL,
    starts_at    DATETIME    NOT NULL,
    ends_at      DATETIME    NOT NULL,
    reason       VARCHAR(255) NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_staff_time_off        PRIMARY KEY (time_off_id),
    CONSTRAINT fk_staff_time_off_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_user   FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_time_off_span  CHECK (ends_at > starts_at),
    CONSTRAINT chk_staff_time_off_status CHECK (status IN ('active','cancelled')),

    INDEX idx_staff_time_off_staff (tenant_id, user_id, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_holds (
    hold_id              VARCHAR(36) NOT NULL,
    tenant_id            VARCHAR(36) NOT NULL,
    branch_id            VARCHAR(36) NOT NULL,
    tenant_customer_id   VARCHAR(36) NULL,
    service_id           VARCHAR(36) NOT NULL,
    staff_id             VARCHAR(36) NOT NULL,
    scheduled_date       DATE        NOT NULL,
    scheduled_time       TIME        NOT NULL,
    duration_minutes     INT         NOT NULL,
    status               VARCHAR(20) NOT NULL DEFAULT 'active',
    payment_id           VARCHAR(36) NULL,
    appointment_id       VARCHAR(36) NULL,
    expires_at           DATETIME    NOT NULL,
    created_by           VARCHAR(36) NULL,
    created_at           TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at          DATETIME    NULL,
    updated_at           TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_booking_holds          PRIMARY KEY (hold_id),
    CONSTRAINT fk_booking_holds_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_service  FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_staff    FOREIGN KEY (staff_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_booking_holds_status  CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_booking_holds_duration CHECK (duration_minutes > 0),

    INDEX idx_booking_holds_staff_slot (tenant_id, staff_id, scheduled_date, status, expires_at),
    INDEX idx_booking_holds_expiry     (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE appointments
  ADD COLUMN booking_hold_id VARCHAR(36) NULL AFTER booking_source,
  ADD INDEX idx_appointments_hold (booking_hold_id),
  ADD CONSTRAINT fk_appointments_hold
    FOREIGN KEY (booking_hold_id) REFERENCES booking_holds(hold_id)
    ON DELETE SET NULL ON UPDATE CASCADE;
