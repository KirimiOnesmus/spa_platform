CREATE TABLE IF NOT EXISTS notification_templates (
    template_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NULL,
    template_key  VARCHAR(100) NOT NULL,
    channel       VARCHAR(20)  NOT NULL,
    language      VARCHAR(10)  NOT NULL DEFAULT 'en',
    subject       VARCHAR(255) NULL,
    body          TEXT         NOT NULL,
    variables     JSON         NULL,
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    is_system     TINYINT(1)   NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_notification_templates           PRIMARY KEY (template_id),
    CONSTRAINT uq_notification_templates_key       UNIQUE KEY  (tenant_id, template_key, channel, language),
    CONSTRAINT fk_notification_templates_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_template_channel   CHECK (channel IN ('sms','email','push','whatsapp')),

    INDEX idx_notification_templates_tenant        (tenant_id),
    INDEX idx_notification_templates_key           (template_key, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_schedules (
    schedule_id        VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    reference_type     VARCHAR(30)  NOT NULL,
    reference_id       VARCHAR(36)  NOT NULL,
    notification_type  VARCHAR(50)  NOT NULL,
    channel            VARCHAR(20)  NOT NULL,
    recipient_type     VARCHAR(20)  NOT NULL,
    recipient_id       VARCHAR(36)  NOT NULL,
    scheduled_at       TIMESTAMP    NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'pending',
    notification_id    VARCHAR(36)  NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_notification_schedules            PRIMARY KEY (schedule_id),
    CONSTRAINT fk_notification_schedules_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_schedule_channel    CHECK (channel        IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notification_schedule_status     CHECK (status         IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notification_schedule_recipient  CHECK (recipient_type IN ('customer','user')),

    INDEX idx_notification_schedules_tenant         (tenant_id),
    INDEX idx_notification_schedules_reference      (reference_type, reference_id),
    INDEX idx_notification_schedules_scheduled      (status, scheduled_at),
    INDEX idx_notification_schedules_type           (tenant_id, notification_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
