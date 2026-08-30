CREATE TABLE IF NOT EXISTS staff_shifts (
    shift_id            VARCHAR(36) NOT NULL,
    tenant_id           VARCHAR(36) NOT NULL,
    branch_id           VARCHAR(36) NOT NULL,
    user_id             VARCHAR(36) NOT NULL,
    card_id             VARCHAR(36) NULL,
    clock_in_at         TIMESTAMP   NOT NULL,
    clock_out_at        TIMESTAMP   NULL,
    duration_minutes    INT         NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'open',
    source              VARCHAR(20) NOT NULL DEFAULT 'scan',
    clock_in_device_id  VARCHAR(36) NULL,
    clock_out_device_id VARCHAR(36) NULL,
    edited_by           VARCHAR(36) NULL,
    edited_at           TIMESTAMP   NULL,
    edit_reason         VARCHAR(500) NULL,
    created_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_staff_shifts           PRIMARY KEY (shift_id),
    CONSTRAINT fk_staff_shifts_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)              ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id)             ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_user      FOREIGN KEY (user_id)   REFERENCES users(user_id)                  ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_card      FOREIGN KEY (card_id)   REFERENCES staff_id_cards(card_id)         ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_in_device FOREIGN KEY (clock_in_device_id)  REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_out_device FOREIGN KEY (clock_out_device_id) REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_shifts_status   CHECK (status IN ('open','closed','auto_closed','edited')),
    CONSTRAINT chk_staff_shifts_source   CHECK (source IN ('scan','manual')),

    -- Locating a user's open shift is the hot path on every scan.
    INDEX idx_staff_shifts_open          (tenant_id, user_id, clock_out_at),
    INDEX idx_staff_shifts_branch_date   (tenant_id, branch_id, clock_in_at),
    INDEX idx_staff_shifts_user_date     (tenant_id, user_id, clock_in_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
