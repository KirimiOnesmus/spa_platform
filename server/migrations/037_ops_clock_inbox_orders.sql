-- Clock-in from the app, shift breaks, in-app inbox, order release / courier tracking.

ALTER TABLE staff_shifts DROP CONSTRAINT chk_staff_shifts_source;
ALTER TABLE staff_shifts
  ADD CONSTRAINT chk_staff_shifts_source CHECK (source IN ('scan','manual','app'));

CREATE TABLE IF NOT EXISTS shift_breaks (
    break_id     VARCHAR(36) NOT NULL,
    shift_id     VARCHAR(36) NOT NULL,
    break_type   VARCHAR(20) NOT NULL,
    started_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at     TIMESTAMP   NULL,
    created_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_shift_breaks        PRIMARY KEY (break_id),
    CONSTRAINT fk_shift_breaks_shift  FOREIGN KEY (shift_id) REFERENCES staff_shifts(shift_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_shift_breaks_type  CHECK (break_type IN ('tea','lunch')),

    INDEX idx_shift_breaks_shift      (shift_id, ended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders DROP CONSTRAINT chk_orders_status;
ALTER TABLE orders
  ADD CONSTRAINT chk_orders_status CHECK (status IN (
    'pending_payment','confirmed','preparing','ready_for_pickup',
    'out_for_delivery','in_transit','completed','cancelled','refunded','returned'
  ));

ALTER TABLE orders
  ADD COLUMN assigned_dispatch_id VARCHAR(36) NULL AFTER dispatched_by,
  ADD COLUMN released_at TIMESTAMP NULL AFTER assigned_dispatch_id,
  ADD COLUMN pickup_verified_at TIMESTAMP NULL AFTER released_at,
  ADD COLUMN courier_name VARCHAR(150) NULL AFTER pickup_verified_at,
  ADD COLUMN courier_notes TEXT NULL AFTER courier_name,
  ADD INDEX idx_orders_dispatch (assigned_dispatch_id),
  ADD CONSTRAINT fk_orders_dispatch
    FOREIGN KEY (assigned_dispatch_id) REFERENCES users(user_id)
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS inbox_messages (
    message_id         VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NULL,
    sender_id          VARCHAR(36)  NULL,
    audience           VARCHAR(20)  NOT NULL DEFAULT 'user',
    recipient_user_id  VARCHAR(36)  NULL,
    title              VARCHAR(200) NOT NULL,
    body               TEXT         NOT NULL,
    link               VARCHAR(500) NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_inbox_messages       PRIMARY KEY (message_id),
    CONSTRAINT chk_inbox_audience      CHECK (audience IN ('user','tenant','platform')),
    CONSTRAINT fk_inbox_tenant         FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_sender         FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_recipient      FOREIGN KEY (recipient_user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_inbox_recipient          (recipient_user_id, created_at),
    INDEX idx_inbox_tenant             (tenant_id, created_at),
    INDEX idx_inbox_audience           (audience, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inbox_reads (
    message_id  VARCHAR(36) NOT NULL,
    user_id     VARCHAR(36) NOT NULL,
    read_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_inbox_reads PRIMARY KEY (message_id, user_id),
    CONSTRAINT fk_inbox_reads_message FOREIGN KEY (message_id) REFERENCES inbox_messages(message_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_reads_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
