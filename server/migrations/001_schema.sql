-- PostgreSQL schema for a fresh database.
-- This is the end state of the previous 001–046 migrations.
-- Historical files live in migrations/legacy/ and are not applied by npm run migrate.
--
-- Existing local databases that already ran 001–046 should NOT re-run this on top
-- expecting ALTERs. For a new host database, run: npm run migrate
-- ---------------------------------------------------------------------------
-- Tenancy
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenants (
    tenant_id         VARCHAR(36)  NOT NULL,
    name              VARCHAR(150) NOT NULL,
    slug              VARCHAR(100) NOT NULL,
    logo_path         VARCHAR(255) NULL,
    primary_color     VARCHAR(20)  NULL,
    secondary_color   VARCHAR(20)  NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'trial',
    subscription_plan VARCHAR(50)  NULL,
    default_timezone  VARCHAR(50)  NOT NULL DEFAULT 'Africa/Nairobi',
    created_at        TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenants      PRIMARY KEY (tenant_id),
    CONSTRAINT uq_tenants_slug UNIQUE (slug),
    CONSTRAINT chk_tenant_status CHECK (status IN ('trial','active','suspended','closed'))

);

CREATE TABLE IF NOT EXISTS branches (
    branch_id                 VARCHAR(36)  NOT NULL,
    tenant_id                 VARCHAR(36)  NOT NULL,
    name                      VARCHAR(150) NOT NULL,
    location_type             VARCHAR(20)  NOT NULL DEFAULT 'branch',
    address                   VARCHAR(255) NULL,
    town                      VARCHAR(100) NULL,
    phone                     VARCHAR(20)  NULL,
    email                     VARCHAR(150) NULL,
    description               TEXT         NULL,
    image_url                 TEXT         NULL,
    opening_hours             JSONB         NULL,
    timezone                  VARCHAR(50)  NOT NULL DEFAULT 'Africa/Nairobi',
    min_advance_notice_hours  INT          NOT NULL DEFAULT 2,
    max_advance_booking_days  INT          NOT NULL DEFAULT 90,
    cancellation_window_hours INT          NOT NULL DEFAULT 24,
    is_active                 SMALLINT   NOT NULL DEFAULT 1,
    is_public                 SMALLINT   NOT NULL DEFAULT 1,
    created_at                TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_branches        PRIMARY KEY (branch_id),
    CONSTRAINT fk_branches_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_branch_type    CHECK (location_type IN ('main','branch','warehouse'))
);

CREATE TABLE IF NOT EXISTS platform_settings (
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    description   VARCHAR(500) NULL,
    is_secret     SMALLINT   NOT NULL DEFAULT 0,
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_platform_settings PRIMARY KEY (setting_key)

);

CREATE TABLE IF NOT EXISTS tenant_settings (
    setting_id    VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    branch_id     VARCHAR(36)  NULL,
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_settings        PRIMARY KEY (setting_id),
    CONSTRAINT uq_tenant_settings_key    UNIQUE (tenant_id, branch_id, setting_key),
    CONSTRAINT fk_tenant_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_settings_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customer_identities (
    customer_id    VARCHAR(36)  NOT NULL,
    name           VARCHAR(150) NOT NULL,
    email          VARCHAR(150) NULL,
    phone          VARCHAR(20)  NOT NULL,
    phone_verified SMALLINT   NOT NULL DEFAULT 0,
    email_verified SMALLINT   NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_identities       PRIMARY KEY (customer_id),
    CONSTRAINT uq_customer_identities_phone UNIQUE (phone)
);

CREATE TABLE IF NOT EXISTS tenant_customers (
    tenant_customer_id VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    customer_id        VARCHAR(36) NOT NULL,
    marketing_consent  SMALLINT  NOT NULL DEFAULT 0,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    first_visit_at     TIMESTAMPTZ    NULL,
    last_visit_at      TIMESTAMPTZ    NULL,
    notes              TEXT        NULL,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_customers          PRIMARY KEY (tenant_customer_id),
    CONSTRAINT uq_tenant_customers_pair     UNIQUE (tenant_id, customer_id),
    CONSTRAINT fk_tenant_customers_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_customers_customer FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_tenant_customer_status   CHECK (status IN ('active','blocked','deleted'))
);

CREATE TABLE IF NOT EXISTS users (
    user_id               VARCHAR(36)  NOT NULL,
    tenant_id             VARCHAR(36)  NULL,
    role                  VARCHAR(30)  NOT NULL,
    name                  VARCHAR(150) NOT NULL,
    email                 VARCHAR(150) NOT NULL,
    phone                 VARCHAR(20)  NULL,
    job_title             VARCHAR(150) NULL,
    photo_url             TEXT         NULL,
    password_hash         VARCHAR(255) NOT NULL,
    status                VARCHAR(20)  NOT NULL DEFAULT 'active',
    totp_secret           VARCHAR(255) NULL,
    totp_enabled          SMALLINT   NOT NULL DEFAULT 0,
    totp_verified_at      TIMESTAMPTZ    NULL,
    failed_login_attempts INT          NOT NULL DEFAULT 0,
    locked_until          TIMESTAMPTZ    NULL,
    last_login_at         TIMESTAMPTZ    NULL,
    password_changed_at   TIMESTAMPTZ    NULL,
    must_change_password  SMALLINT   NOT NULL DEFAULT 0,
    email_verified        SMALLINT   NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by            VARCHAR(36)  NULL,
    CONSTRAINT pk_users         PRIMARY KEY (user_id),
    CONSTRAINT uq_users_email   UNIQUE (email),
    CONSTRAINT fk_users_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_users_role   CHECK (role IN ('system_admin','owner','manager','dispatch_officer','staff')),
    CONSTRAINT chk_users_status CHECK (status IN ('active','inactive','suspended')),
    CONSTRAINT chk_users_tenant_role CHECK (
        (role = 'system_admin' AND tenant_id IS NULL)
        OR (role != 'system_admin' AND tenant_id IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS user_branch_assignments (
    assignment_id VARCHAR(36) NOT NULL,
    user_id       VARCHAR(36) NOT NULL,
    tenant_id     VARCHAR(36) NOT NULL,
    branch_id     VARCHAR(36) NOT NULL,
    assigned_at   TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by   VARCHAR(36) NULL,
    CONSTRAINT pk_user_branch_assignments      PRIMARY KEY (assignment_id),
    CONSTRAINT uq_user_branch_assignments_pair UNIQUE (user_id, branch_id),
    CONSTRAINT fk_uba_user   FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_uba_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_uba_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_id     VARCHAR(36)  NOT NULL,
    user_id      VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NULL,
    token_hash   VARCHAR(255) NOT NULL,
    family_id    VARCHAR(36)  NOT NULL,
    is_revoked   SMALLINT   NOT NULL DEFAULT 0,
    mfa_verified SMALLINT   NOT NULL DEFAULT 0,
    ip_address   VARCHAR(45)  NULL,
    user_agent   VARCHAR(500) NULL,
    expires_at   TIMESTAMPTZ    NOT NULL,
    used_at      TIMESTAMPTZ    NULL,
    created_at   TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_refresh_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS mfa_pending_tokens (
    token_id   VARCHAR(36)  NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    user_id    VARCHAR(36)  NOT NULL,
    expires_at TIMESTAMPTZ    NOT NULL,
    created_at TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_mfa_pending_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_mfa_pending_tokens_user UNIQUE (user_id),
    CONSTRAINT uq_mfa_pending_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_mfa_pending_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_id     VARCHAR(36)  NOT NULL,
    user_id      VARCHAR(36)  NOT NULL,
    token_hash   VARCHAR(255) NOT NULL,
    expires_at   TIMESTAMPTZ    NOT NULL,
    used_at      TIMESTAMPTZ    NULL,
    requested_ip VARCHAR(45)  NULL,
    created_at   TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_password_reset_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_password_reset_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_password_reset_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    audit_id       VARCHAR(36)  NOT NULL,
    actor_id       VARCHAR(36)  NULL,
    actor_role     VARCHAR(50)  NULL,
    tenant_id      VARCHAR(36)  NULL,
    branch_id      VARCHAR(36)  NULL,
    action         VARCHAR(100) NOT NULL,
    target_type    VARCHAR(100) NULL,
    target_id      VARCHAR(36)  NULL,
    changes        JSONB         NULL,
    ip_address     VARCHAR(45)  NULL,
    user_agent     VARCHAR(500) NULL,
    request_id     VARCHAR(36)  NULL,
    status         VARCHAR(10)  NOT NULL DEFAULT 'success',
    failure_reason VARCHAR(500) NULL,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_audit_logs    PRIMARY KEY (audit_id),
    CONSTRAINT chk_audit_status CHECK (status IN ('success','failure'))
);

-- ---------------------------------------------------------------------------
-- API clients
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenant_api_clients (
    client_id          VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    name               VARCHAR(150) NOT NULL,
    environment        VARCHAR(20)  NOT NULL DEFAULT 'production',
    client_key         VARCHAR(100) NOT NULL,
    client_secret_hash VARCHAR(255) NOT NULL,
    allowed_origins    TEXT         NULL,
    scopes             JSONB         NULL,
    is_active          SMALLINT   NOT NULL DEFAULT 1,
    revoked_at         TIMESTAMPTZ    NULL,
    last_used_at       TIMESTAMPTZ    NULL,
    created_by         VARCHAR(36)  NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_api_clients        PRIMARY KEY (client_id),
    CONSTRAINT uq_tenant_api_clients_key    UNIQUE (client_key),
    CONSTRAINT fk_tenant_api_clients_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS api_client_request_logs (
    log_id         VARCHAR(36)  NOT NULL,
    client_id      VARCHAR(36)  NULL,
    tenant_id      VARCHAR(36)  NULL,
    client_key     VARCHAR(100) NULL,
    method         VARCHAR(10)  NOT NULL,
    path           VARCHAR(255) NOT NULL,
    query_string   VARCHAR(500) NULL,
    status_code    SMALLINT     NOT NULL,
    duration_ms    INT          NOT NULL DEFAULT 0,
    outcome        VARCHAR(32)  NOT NULL,
    error_code     VARCHAR(64)  NULL,
    error_message  VARCHAR(500) NULL,
    missing_scopes JSONB         NULL,
    ip_address     VARCHAR(45)  NULL,
    user_agent     VARCHAR(500) NULL,
    origin         VARCHAR(255) NULL,
    request_id     VARCHAR(36)  NULL,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_api_client_request_logs PRIMARY KEY (log_id),
    CONSTRAINT chk_api_client_request_outcome CHECK (outcome IN ('success','auth_failed','forbidden','not_found','client_error','error')),
    CONSTRAINT fk_api_client_request_logs_client FOREIGN KEY (client_id) REFERENCES tenant_api_clients(client_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_api_client_request_logs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE SET NULL ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS service_categories (
    category_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    name          VARCHAR(150) NOT NULL,
    description   TEXT         NULL,
    display_order INT          NOT NULL DEFAULT 0,
    is_active     SMALLINT   NOT NULL DEFAULT 1,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_service_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_service_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS services (
    service_id       VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    category_id      VARCHAR(36)   NULL,
    name             VARCHAR(150)  NOT NULL,
    description      TEXT          NULL,
    image_url        TEXT          NULL,
    duration_minutes INT           NOT NULL DEFAULT 60,
    base_price       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    deposit_required SMALLINT    NOT NULL DEFAULT 0,
    deposit_amount   DECIMAL(10,2) NULL,
    is_active        SMALLINT    NOT NULL DEFAULT 1,
    display_order    INT           NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_services          PRIMARY KEY (service_id),
    CONSTRAINT fk_services_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories(category_id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS branch_services (
    branch_service_id VARCHAR(36)   NOT NULL,
    branch_id         VARCHAR(36)   NOT NULL,
    tenant_id         VARCHAR(36)   NOT NULL,
    service_id        VARCHAR(36)   NOT NULL,
    custom_price      DECIMAL(10,2) NULL,
    custom_duration   INT           NULL,
    is_available      SMALLINT    NOT NULL DEFAULT 1,
    created_at        TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_branch_services         PRIMARY KEY (branch_service_id),
    CONSTRAINT uq_branch_services_pair    UNIQUE (branch_id, service_id),
    CONSTRAINT fk_branch_services_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS staff_services (
    staff_service_id          VARCHAR(36)    NOT NULL,
    user_id                   VARCHAR(36)    NOT NULL,
    service_id                VARCHAR(36)    NOT NULL,
    tenant_id                 VARCHAR(36)    NOT NULL,
    branch_id                 VARCHAR(36)    NOT NULL,
    status                    VARCHAR(20)    NOT NULL DEFAULT 'active',
    duration_override_minutes INT            NULL,
    price_override_kes        DECIMAL(12,2)  NULL,
    created_at                TIMESTAMPTZ      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMPTZ      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_services               PRIMARY KEY (staff_service_id),
    CONSTRAINT uq_staff_services_assignment    UNIQUE (tenant_id, branch_id, user_id, service_id),
    CONSTRAINT fk_staff_services_user          FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_service       FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_tenant        FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_branch        FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_services_status       CHECK (status IN ('active','inactive'))
);

CREATE TABLE IF NOT EXISTS catalogue_packages (
    package_id       VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    branch_id        VARCHAR(36)   NULL,
    name             VARCHAR(150)  NOT NULL,
    package_type     VARCHAR(50)   NOT NULL DEFAULT 'other',
    description      TEXT          NULL,
    image_url        TEXT          NULL,
    price            DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    duration_minutes INT           NULL,
    is_active        SMALLINT    NOT NULL DEFAULT 1,
    is_public        SMALLINT    NOT NULL DEFAULT 1,
    display_order    INT           NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_catalogue_packages        PRIMARY KEY (package_id),
    CONSTRAINT fk_catalogue_packages_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_catalogue_packages_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS catalogue_package_items (
    item_id    VARCHAR(36) NOT NULL,
    package_id VARCHAR(36) NOT NULL,
    service_id VARCHAR(36) NOT NULL,
    quantity   INT         NOT NULL DEFAULT 1,
    CONSTRAINT pk_catalogue_package_items      PRIMARY KEY (item_id),
    CONSTRAINT uq_catalogue_package_items_pair UNIQUE (package_id, service_id),
    CONSTRAINT fk_cpi_package FOREIGN KEY (package_id) REFERENCES catalogue_packages(package_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cpi_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- Staffing / attendance
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS staff_schedules (
    schedule_id VARCHAR(36) NOT NULL,
    tenant_id   VARCHAR(36) NOT NULL,
    branch_id   VARCHAR(36) NOT NULL,
    user_id     VARCHAR(36) NOT NULL,
    weekday     SMALLINT     NOT NULL,
    start_time  TIME        NOT NULL,
    end_time    TIME        NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_schedules         PRIMARY KEY (schedule_id),
    CONSTRAINT uq_staff_schedules_slot    UNIQUE (tenant_id, branch_id, user_id, weekday, start_time),
    CONSTRAINT fk_staff_schedules_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_schedules_day    CHECK (weekday BETWEEN 0 AND 6),
    CONSTRAINT chk_staff_schedules_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_staff_schedules_span   CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS staff_time_off (
    time_off_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NOT NULL,
    user_id     VARCHAR(36)  NOT NULL,
    branch_id   VARCHAR(36)  NULL,
    starts_at   TIMESTAMPTZ     NOT NULL,
    ends_at     TIMESTAMPTZ     NOT NULL,
    reason      VARCHAR(255) NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'active',
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_time_off         PRIMARY KEY (time_off_id),
    CONSTRAINT fk_staff_time_off_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_time_off_span   CHECK (ends_at > starts_at),
    CONSTRAINT chk_staff_time_off_status CHECK (status IN ('active','cancelled'))
);

CREATE TABLE IF NOT EXISTS staff_id_cards (
    card_id            VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    user_id            VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NULL,
    card_number        VARCHAR(32)  NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'active',
    issued_by          VARCHAR(36)  NULL,
    issued_at          TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deactivated_at     TIMESTAMPTZ    NULL,
    deactivated_reason VARCHAR(255) NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_id_cards         PRIMARY KEY (card_id),
    CONSTRAINT uq_staff_id_cards_number  UNIQUE (tenant_id, card_number),
    CONSTRAINT fk_staff_id_cards_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_id_cards_status CHECK (status IN ('active','inactive','lost','replaced'))
);

CREATE TABLE IF NOT EXISTS qr_tokens (
    qr_token_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NOT NULL,
    card_id     VARCHAR(36)  NOT NULL,
    token_hash  VARCHAR(255) NOT NULL,
    purpose     VARCHAR(30)  NOT NULL DEFAULT 'staff_id',
    version     INT          NOT NULL DEFAULT 1,
    is_active   SMALLINT   NOT NULL DEFAULT 1,
    issued_by   VARCHAR(36)  NULL,
    rotated_at  TIMESTAMPTZ    NULL,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_qr_tokens        PRIMARY KEY (qr_token_id),
    CONSTRAINT uq_qr_tokens_hash   UNIQUE (token_hash),
    CONSTRAINT fk_qr_tokens_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_qr_tokens_card   FOREIGN KEY (card_id) REFERENCES staff_id_cards(card_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_qr_tokens_purpose CHECK (purpose IN ('staff_id'))
);

CREATE TABLE IF NOT EXISTS attendance_devices (
    device_id          VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NOT NULL,
    name               VARCHAR(150) NOT NULL,
    device_key         VARCHAR(100) NOT NULL,
    device_secret_hash VARCHAR(255) NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'active',
    last_seen_at       TIMESTAMPTZ    NULL,
    provisioned_by     VARCHAR(36)  NULL,
    revoked_at         TIMESTAMPTZ    NULL,
    revoked_by         VARCHAR(36)  NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_attendance_devices        PRIMARY KEY (device_id),
    CONSTRAINT uq_attendance_devices_key    UNIQUE (device_key),
    CONSTRAINT fk_attendance_devices_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_attendance_devices_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_attendance_devices_status CHECK (status IN ('active','revoked'))
);

CREATE TABLE IF NOT EXISTS staff_shifts (
    shift_id            VARCHAR(36)  NOT NULL,
    tenant_id           VARCHAR(36)  NOT NULL,
    branch_id           VARCHAR(36)  NOT NULL,
    user_id             VARCHAR(36)  NOT NULL,
    card_id             VARCHAR(36)  NULL,
    clock_in_at         TIMESTAMPTZ    NOT NULL,
    clock_out_at        TIMESTAMPTZ    NULL,
    duration_minutes    INT          NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'open',
    source              VARCHAR(20)  NOT NULL DEFAULT 'scan',
    clock_in_device_id  VARCHAR(36)  NULL,
    clock_out_device_id VARCHAR(36)  NULL,
    edited_by           VARCHAR(36)  NULL,
    edited_at           TIMESTAMPTZ    NULL,
    edit_reason         VARCHAR(500) NULL,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_shifts            PRIMARY KEY (shift_id),
    CONSTRAINT fk_staff_shifts_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_user       FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_card       FOREIGN KEY (card_id) REFERENCES staff_id_cards(card_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_in_device  FOREIGN KEY (clock_in_device_id) REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_out_device FOREIGN KEY (clock_out_device_id) REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_shifts_status    CHECK (status IN ('open','closed','auto_closed','edited')),
    CONSTRAINT chk_staff_shifts_source    CHECK (source IN ('scan','manual','app'))
);

CREATE TABLE IF NOT EXISTS shift_breaks (
    break_id   VARCHAR(36) NOT NULL,
    shift_id   VARCHAR(36) NOT NULL,
    break_type VARCHAR(20) NOT NULL,
    started_at TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at   TIMESTAMPTZ   NULL,
    created_at TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_shift_breaks       PRIMARY KEY (break_id),
    CONSTRAINT fk_shift_breaks_shift FOREIGN KEY (shift_id) REFERENCES staff_shifts(shift_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_shift_breaks_type CHECK (break_type IN ('tea','lunch'))
);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS booking_holds (
    hold_id            VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    branch_id          VARCHAR(36) NOT NULL,
    tenant_customer_id VARCHAR(36) NULL,
    service_id         VARCHAR(36) NOT NULL,
    staff_id           VARCHAR(36) NOT NULL,
    scheduled_date     DATE        NOT NULL,
    scheduled_time     TIME        NOT NULL,
    duration_minutes   INT         NOT NULL,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    payment_id         VARCHAR(36) NULL,
    appointment_id     VARCHAR(36) NULL,
    expires_at         TIMESTAMPTZ    NOT NULL,
    created_by         VARCHAR(36) NULL,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at        TIMESTAMPTZ    NULL,
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_booking_holds           PRIMARY KEY (hold_id),
    CONSTRAINT fk_booking_holds_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_customer  FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_service   FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_staff     FOREIGN KEY (staff_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_booking_holds_status   CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_booking_holds_duration CHECK (duration_minutes > 0)
);

CREATE TABLE IF NOT EXISTS appointments (
    appointment_id      VARCHAR(36)   NOT NULL,
    tenant_id           VARCHAR(36)   NOT NULL,
    branch_id           VARCHAR(36)   NOT NULL,
    tenant_customer_id  VARCHAR(36)   NOT NULL,
    service_id          VARCHAR(36)   NOT NULL,
    staff_id            VARCHAR(36)   NULL,
    status              VARCHAR(20)   NOT NULL DEFAULT 'scheduled',
    scheduled_date      DATE          NOT NULL,
    scheduled_time      TIME          NOT NULL,
    duration_minutes    INT           NOT NULL,
    price               DECIMAL(10,2) NOT NULL,
    deposit_amount      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    deposit_paid        SMALLINT    NOT NULL DEFAULT 0,
    notes               TEXT          NULL,
    booking_source      VARCHAR(20)   NOT NULL DEFAULT 'online',
    booking_hold_id     VARCHAR(36)   NULL,
    internal_notes      TEXT          NULL,
    cancellation_reason TEXT          NULL,
    cancelled_by        VARCHAR(36)   NULL,
    cancelled_at        TIMESTAMPTZ     NULL,
    completed_at        TIMESTAMPTZ     NULL,
    reminder_sent       SMALLINT    NOT NULL DEFAULT 0,
    created_by          VARCHAR(36)   NULL,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_appointments          PRIMARY KEY (appointment_id),
    CONSTRAINT fk_appointments_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_service  FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_staff    FOREIGN KEY (staff_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_hold     FOREIGN KEY (booking_hold_id) REFERENCES booking_holds(hold_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_appointments_status  CHECK (status IN ('scheduled','confirmed','in_progress','completed','cancelled','no_show'))
);

CREATE TABLE IF NOT EXISTS appointment_status_history (
    history_id      VARCHAR(36) NOT NULL,
    appointment_id  VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    reason          TEXT        NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_appointment_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_ash_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(appointment_id) ON DELETE CASCADE ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- Inventory / orders
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_categories (
    category_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    name          VARCHAR(150) NOT NULL,
    description   TEXT         NULL,
    display_order INT          NOT NULL DEFAULT 0,
    is_active     SMALLINT   NOT NULL DEFAULT 1,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_product_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_product_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS products (
    product_id    VARCHAR(36)   NOT NULL,
    tenant_id     VARCHAR(36)   NOT NULL,
    category_id   VARCHAR(36)   NULL,
    name          VARCHAR(150)  NOT NULL,
    sku           VARCHAR(100)  NULL,
    description   TEXT          NULL,
    unit_price    DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    is_serialized SMALLINT    NOT NULL DEFAULT 0,
    is_active     SMALLINT    NOT NULL DEFAULT 1,
    created_at    TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_products          PRIMARY KEY (product_id),
    CONSTRAINT fk_products_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES product_categories(category_id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory (
    inventory_id        VARCHAR(36) NOT NULL,
    tenant_id           VARCHAR(36) NOT NULL,
    product_id          VARCHAR(36) NOT NULL,
    quantity            INT         NOT NULL DEFAULT 0,
    low_stock_threshold INT         NOT NULL DEFAULT 5,
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inventory         PRIMARY KEY (inventory_id),
    CONSTRAINT uq_inventory_product UNIQUE (tenant_id, product_id),
    CONSTRAINT fk_inventory_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_inventory_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_inventory_qty    CHECK (quantity >= 0)
);

CREATE TABLE IF NOT EXISTS stock_movements (
    movement_id     VARCHAR(36)  NOT NULL,
    tenant_id       VARCHAR(36)  NOT NULL,
    product_id      VARCHAR(36)  NOT NULL,
    branch_id       VARCHAR(36)  NULL,
    movement_type   VARCHAR(30)  NOT NULL,
    quantity        INT          NOT NULL,
    quantity_before INT          NOT NULL,
    quantity_after  INT          NOT NULL,
    reference_type  VARCHAR(50)  NULL,
    reference_id    VARCHAR(36)  NULL,
    notes           TEXT         NULL,
    created_by      VARCHAR(36)  NULL,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_stock_movements         PRIMARY KEY (movement_id),
    CONSTRAINT fk_stock_movements_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_stock_movement_type    CHECK (movement_type IN ('purchase','sale','adjustment','transfer_in','transfer_out','return','write_off'))
);

CREATE TABLE IF NOT EXISTS stock_transfers (
    transfer_id    VARCHAR(36) NOT NULL,
    tenant_id      VARCHAR(36) NOT NULL,
    from_branch_id VARCHAR(36) NULL,
    to_branch_id   VARCHAR(36) NOT NULL,
    status         VARCHAR(30) NOT NULL DEFAULT 'draft',
    notes          TEXT        NULL,
    dispatched_at  TIMESTAMPTZ   NULL,
    dispatched_by  VARCHAR(36) NULL,
    received_at    TIMESTAMPTZ   NULL,
    received_by    VARCHAR(36) NULL,
    created_by     VARCHAR(36) NULL,
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_stock_transfers        PRIMARY KEY (transfer_id),
    CONSTRAINT fk_stock_transfers_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_from   FOREIGN KEY (from_branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_to     FOREIGN KEY (to_branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_stock_transfer_status CHECK (status IN ('draft','dispatched','partially_received','received','discrepancy_flagged','closed'))
);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    item_id           VARCHAR(36) NOT NULL,
    transfer_id       VARCHAR(36) NOT NULL,
    product_id        VARCHAR(36) NOT NULL,
    quantity_sent     INT         NOT NULL,
    quantity_received INT         NULL,
    notes             TEXT        NULL,
    CONSTRAINT pk_stock_transfer_items          PRIMARY KEY (item_id),
    CONSTRAINT fk_stock_transfer_items_transfer FOREIGN KEY (transfer_id) REFERENCES stock_transfers(transfer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfer_items_product  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
    order_id              VARCHAR(36)   NOT NULL,
    tenant_id             VARCHAR(36)   NOT NULL,
    branch_id             VARCHAR(36)   NOT NULL,
    tenant_customer_id    VARCHAR(36)   NOT NULL,
    status                VARCHAR(30)   NOT NULL DEFAULT 'pending_payment',
    order_type            VARCHAR(20)   NOT NULL DEFAULT 'retail',
    subtotal              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    discount_amount       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_amount          DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    amount_paid           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    notes                 TEXT          NULL,
    delivery_address      TEXT          NULL,
    dispatched_at         TIMESTAMPTZ     NULL,
    dispatched_by         VARCHAR(36)   NULL,
    assigned_dispatch_id  VARCHAR(36)   NULL,
    released_at           TIMESTAMPTZ     NULL,
    pickup_verified_at    TIMESTAMPTZ     NULL,
    courier_name          VARCHAR(150)  NULL,
    courier_notes         TEXT          NULL,
    completed_at          TIMESTAMPTZ     NULL,
    cancelled_at          TIMESTAMPTZ     NULL,
    cancellation_reason   TEXT          NULL,
    created_by            VARCHAR(36)   NULL,
    created_at            TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_orders            PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_customer   FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_dispatch   FOREIGN KEY (assigned_dispatch_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_orders_status    CHECK (status IN (
      'pending_payment','confirmed','preparing','ready_for_pickup',
      'out_for_delivery','in_transit','completed','cancelled','refunded','returned'
    )),
    CONSTRAINT chk_orders_type      CHECK (order_type IN ('retail','delivery'))
);

CREATE TABLE IF NOT EXISTS order_items (
    item_id     VARCHAR(36)   NOT NULL,
    order_id    VARCHAR(36)   NOT NULL,
    product_id  VARCHAR(36)   NOT NULL,
    quantity    INT           NOT NULL,
    unit_price  DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    created_at  TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_order_items         PRIMARY KEY (item_id),
    CONSTRAINT fk_order_items_order   FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_order_items_qty    CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS order_status_history (
    history_id      VARCHAR(36) NOT NULL,
    order_id        VARCHAR(36) NOT NULL,
    previous_status VARCHAR(30) NULL,
    new_status      VARCHAR(30) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_order_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS payment_accounts (
    account_id           VARCHAR(36)  NOT NULL,
    tenant_id            VARCHAR(36)  NOT NULL,
    branch_id            VARCHAR(36)  NULL,
    provider             VARCHAR(20)  NOT NULL,
    account_name         VARCHAR(150) NOT NULL,
    merchant_reference   VARCHAR(150) NULL,
    credentials_ref      TEXT         NOT NULL,
    is_default           SMALLINT   NOT NULL DEFAULT 0,
    is_active            SMALLINT   NOT NULL DEFAULT 1,
    verification_status  VARCHAR(20)  NOT NULL DEFAULT 'unverified',
    created_by           VARCHAR(36)  NULL,
    created_at           TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_accounts           PRIMARY KEY (account_id),
    CONSTRAINT fk_payment_accounts_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_accounts_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payment_accounts_provider CHECK (provider IN ('mpesa','kcb','equity','im_bank','cash'))
);

CREATE TABLE IF NOT EXISTS payments (
    payment_id         VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    branch_id          VARCHAR(36)   NULL,
    account_id         VARCHAR(36)   NULL,
    reference_type     VARCHAR(30)   NOT NULL,
    reference_id       VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NULL,
    payer_phone        VARCHAR(20)   NULL,
    amount             DECIMAL(10,2) NOT NULL,
    currency           VARCHAR(3)    NOT NULL DEFAULT 'KES',
    payment_method     VARCHAR(20)   NOT NULL,
    payment_purpose    VARCHAR(20)   NOT NULL DEFAULT 'full',
    status             VARCHAR(20)   NOT NULL DEFAULT 'pending',
    gateway_ref        VARCHAR(255)  NULL,
    gateway_response   JSONB          NULL,
    confirmed_at       TIMESTAMPTZ     NULL,
    confirmed_by       VARCHAR(36)   NULL,
    refunded_at        TIMESTAMPTZ     NULL,
    refund_reason      TEXT          NULL,
    notes              TEXT          NULL,
    created_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payments           PRIMARY KEY (payment_id),
    CONSTRAINT fk_payments_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_payments_account   FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payments_method   CHECK (payment_method IN ('mpesa','kcb','equity','im_bank','cash')),
    CONSTRAINT chk_payments_purpose  CHECK (payment_purpose IN ('full','deposit','balance')),
    CONSTRAINT chk_payments_status   CHECK (status IN ('pending','confirmed','refunded','partial_refund','failed')),
    CONSTRAINT chk_payments_ref_type CHECK (reference_type IN ('appointment','order','package_inquiry','booking_hold'))
);

CREATE TABLE IF NOT EXISTS payment_provider_configs (
    provider_config_id VARCHAR(36) NOT NULL,
    provider VARCHAR(20) NOT NULL CHECK (provider IN ('mpesa','kcb','equity','im_bank','cash')),
    environment VARCHAR(20) NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','production')),
    status VARCHAR(20) NOT NULL DEFAULT 'inactive' CHECK (status IN ('active','inactive')),
    credentials_ref TEXT NULL,
    webhook_secret_ref TEXT NULL,
    callback_path VARCHAR(255) NOT NULL,
    last_test_status VARCHAR(20) NOT NULL DEFAULT 'never' CHECK (last_test_status IN ('never','success','failed','not_supported')),
    last_tested_at TIMESTAMPTZ NULL,
    last_test_message VARCHAR(500) NULL,
    created_by VARCHAR(36) NULL,
    updated_by VARCHAR(36) NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_provider_configs PRIMARY KEY (provider_config_id),
    CONSTRAINT uq_payment_provider_environment UNIQUE (provider, environment)
);

CREATE TABLE IF NOT EXISTS payment_attempts (
    attempt_id          VARCHAR(36)  NOT NULL,
    payment_id          VARCHAR(36)  NOT NULL,
    tenant_id           VARCHAR(36)  NOT NULL,
    account_id          VARCHAR(36)  NOT NULL,
    provider            VARCHAR(20) NOT NULL CHECK (provider IN ('mpesa','kcb','equity','im_bank','cash')),
    merchant_request_id VARCHAR(150) NULL,
    checkout_request_id VARCHAR(150) NULL,
    provider_request_id VARCHAR(150) NULL,
    payer_phone         VARCHAR(20)  NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','failed','cancelled')),
    result_code         VARCHAR(50)  NULL,
    result_description  VARCHAR(500) NULL,
    response_payload    JSONB         NULL,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_attempts          PRIMARY KEY (attempt_id),
    CONSTRAINT fk_payment_attempts_payment  FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_attempts_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_attempts_account  FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT uq_payment_attempt_checkout UNIQUE (provider, checkout_request_id)
);

CREATE TABLE IF NOT EXISTS payment_exceptions (
    exception_id   VARCHAR(36) NOT NULL,
    tenant_id      VARCHAR(36) NOT NULL,
    payment_id     VARCHAR(36) NOT NULL,
    hold_id        VARCHAR(36) NULL,
    appointment_id VARCHAR(36) NULL,
    reason         VARCHAR(40) NOT NULL,
    status         VARCHAR(20) NOT NULL DEFAULT 'open',
    notes          TEXT        NULL,
    resolved_by    VARCHAR(36) NULL,
    resolved_at    TIMESTAMPTZ    NULL,
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_exceptions         PRIMARY KEY (exception_id),
    CONSTRAINT fk_payment_exceptions_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_hold    FOREIGN KEY (hold_id) REFERENCES booking_holds(hold_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payment_exceptions_reason CHECK (reason IN ('slot_taken','hold_cancelled','hold_unusable')),
    CONSTRAINT chk_payment_exceptions_status CHECK (status IN ('open','resolved','refunded')),
    CONSTRAINT uq_payment_exceptions_payment UNIQUE (payment_id)
);

CREATE TABLE IF NOT EXISTS payment_payer_contacts (
    payer_contact_id VARCHAR(36) NOT NULL,
    tenant_id        VARCHAR(36) NOT NULL,
    payment_id       VARCHAR(36) NOT NULL,
    phone            VARCHAR(20) NOT NULL,
    source           VARCHAR(20) NOT NULL DEFAULT 'stk',
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_payer_contacts PRIMARY KEY (payer_contact_id),
    CONSTRAINT fk_ppc_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ppc_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ppc_source CHECK (source IN ('stk','manual','webhook')),
    CONSTRAINT uq_ppc_payment UNIQUE (payment_id)
);

-- ---------------------------------------------------------------------------
-- Pricing, promotions, packages inquiries, ratings
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS pricing_rules (
    rule_id          VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    service_id       VARCHAR(36)   NULL,
    branch_id        VARCHAR(36)   NULL,
    rule_name        VARCHAR(150)  NOT NULL,
    rule_type        VARCHAR(30)   NOT NULL,
    adjustment_type  VARCHAR(20)   NOT NULL DEFAULT 'fixed',
    adjustment_value DECIMAL(10,2) NOT NULL,
    min_price        DECIMAL(10,2) NULL,
    max_price        DECIMAL(10,2) NULL,
    day_of_week      VARCHAR(20)   NULL,
    time_from        TIME          NULL,
    time_to          TIME          NULL,
    valid_from       DATE          NULL,
    valid_to         DATE          NULL,
    priority         INT           NOT NULL DEFAULT 0,
    is_active        SMALLINT    NOT NULL DEFAULT 1,
    created_by       VARCHAR(36)   NULL,
    created_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_pricing_rules         PRIMARY KEY (rule_id),
    CONSTRAINT fk_pricing_rules_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pricing_rules_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_pricing_rules_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_pricing_rule_type    CHECK (rule_type IN ('peak_hour','off_peak','weekend','holiday','seasonal','branch_override','staff_override')),
    CONSTRAINT chk_pricing_adj_type     CHECK (adjustment_type IN ('fixed','percentage','replace'))
);

CREATE TABLE IF NOT EXISTS promotions (
    promotion_id       VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    branch_id          VARCHAR(36)   NULL,
    tenant_customer_id VARCHAR(36)   NULL,
    name               VARCHAR(150)  NOT NULL,
    description        TEXT          NULL,
    promo_code         VARCHAR(50)   NULL,
    discount_type      VARCHAR(20)   NOT NULL,
    discount_value     DECIMAL(10,2) NOT NULL,
    min_order_amount   DECIMAL(10,2) NULL,
    max_discount_cap   DECIMAL(10,2) NULL,
    usage_limit        INT           NULL,
    usage_count        INT           NOT NULL DEFAULT 0,
    per_customer_limit INT           NULL,
    applies_to         VARCHAR(20)   NOT NULL DEFAULT 'all',
    valid_from         TIMESTAMPTZ      NOT NULL,
    valid_to           TIMESTAMPTZ      NOT NULL,
    is_active          SMALLINT    NOT NULL DEFAULT 1,
    created_by         VARCHAR(36)   NULL,
    created_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_promotions            PRIMARY KEY (promotion_id),
    CONSTRAINT uq_promotions_code       UNIQUE (tenant_id, promo_code),
    CONSTRAINT fk_promotions_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotions_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_promotions_customer   FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_promotions_disc_type CHECK (discount_type IN ('percentage','fixed','free_service')),
    CONSTRAINT chk_promotions_applies   CHECK (applies_to IN ('all','services','products','appointments','orders'))
);

CREATE TABLE IF NOT EXISTS promotion_service_rules (
    rule_id      VARCHAR(36) NOT NULL,
    promotion_id VARCHAR(36) NOT NULL,
    service_id   VARCHAR(36) NOT NULL,
    CONSTRAINT pk_promotion_service_rules      PRIMARY KEY (rule_id),
    CONSTRAINT uq_promotion_service_rules_pair UNIQUE (promotion_id, service_id),
    CONSTRAINT fk_psr_promotion FOREIGN KEY (promotion_id) REFERENCES promotions(promotion_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_psr_service   FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS promotion_usage (
    usage_id           VARCHAR(36)   NOT NULL,
    promotion_id       VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    reference_type     VARCHAR(20)   NOT NULL,
    reference_id       VARCHAR(36)   NOT NULL,
    discount_applied   DECIMAL(10,2) NOT NULL,
    used_at            TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_promotion_usage           PRIMARY KEY (usage_id),
    CONSTRAINT fk_promotion_usage_promotion FOREIGN KEY (promotion_id) REFERENCES promotions(promotion_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_customer  FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS package_inquiries (
    inquiry_id          VARCHAR(36)   NOT NULL,
    tenant_id           VARCHAR(36)   NOT NULL,
    branch_id           VARCHAR(36)   NULL,
    tenant_customer_id  VARCHAR(36)   NOT NULL,
    title               VARCHAR(200)  NOT NULL,
    description         TEXT          NULL,
    status              VARCHAR(20)   NOT NULL DEFAULT 'pending',
    quoted_price        DECIMAL(10,2) NULL,
    deposit_required    DECIMAL(10,2) NULL,
    deposit_paid        SMALLINT    NOT NULL DEFAULT 0,
    final_price         DECIMAL(10,2) NULL,
    scheduled_date      DATE          NULL,
    scheduled_time      TIME          NULL,
    notes               TEXT          NULL,
    internal_notes      TEXT          NULL,
    assigned_to         VARCHAR(36)   NULL,
    expires_at          TIMESTAMPTZ     NULL,
    confirmed_at        TIMESTAMPTZ     NULL,
    completed_at        TIMESTAMPTZ     NULL,
    cancelled_at        TIMESTAMPTZ     NULL,
    cancellation_reason TEXT          NULL,
    created_by          VARCHAR(36)   NULL,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_package_inquiries          PRIMARY KEY (inquiry_id),
    CONSTRAINT fk_package_inquiries_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_assigned FOREIGN KEY (assigned_to) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_package_inquiry_status    CHECK (status IN ('pending','quoted','accepted','deposit_paid','confirmed','completed','cancelled'))
);

CREATE TABLE IF NOT EXISTS package_inquiry_services (
    item_id    VARCHAR(36)   NOT NULL,
    inquiry_id VARCHAR(36)   NOT NULL,
    service_id VARCHAR(36)   NOT NULL,
    quantity   INT           NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NULL,
    notes      TEXT          NULL,
    CONSTRAINT pk_package_inquiry_services PRIMARY KEY (item_id),
    CONSTRAINT fk_pis_inquiry FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_pis_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS package_inquiry_status_history (
    history_id      VARCHAR(36) NOT NULL,
    inquiry_id      VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_package_inquiry_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_pish_inquiry FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_action_tokens (
    token_id           VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    tenant_customer_id VARCHAR(36)  NOT NULL,
    token_hash         VARCHAR(255) NOT NULL,
    action_type        VARCHAR(30)  NOT NULL,
    reference_type     VARCHAR(30)  NOT NULL,
    reference_id       VARCHAR(36)  NOT NULL,
    expires_at         TIMESTAMPTZ    NOT NULL,
    used_at            TIMESTAMPTZ    NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_action_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_customer_action_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_cat_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_cat_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_cat_action_type    CHECK (action_type IN ('booking_view','order_view','package_view','service_rating','product_rating','product_verify')),
    CONSTRAINT chk_cat_reference_type CHECK (reference_type IN ('appointment','order','package_inquiry','service','product'))
);

CREATE TABLE IF NOT EXISTS ratings (
    rating_id               VARCHAR(36) NOT NULL,
    tenant_id               VARCHAR(36) NOT NULL,
    tenant_customer_id      VARCHAR(36) NOT NULL,
    rating_type             VARCHAR(20) NOT NULL,
    reference_id            VARCHAR(36) NOT NULL,
    score                   SMALLINT     NOT NULL,
    comment                 TEXT        NULL,
    owner_response          TEXT        NULL,
    owner_responded_at      TIMESTAMPTZ   NULL,
    published_as_testimonial SMALLINT NOT NULL DEFAULT 0,
    is_verified             SMALLINT  NOT NULL DEFAULT 0,
    token_id                VARCHAR(36) NULL,
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ratings          PRIMARY KEY (rating_id),
    CONSTRAINT fk_ratings_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ratings_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_ratings_score   CHECK (score BETWEEN 1 AND 5),
    CONSTRAINT chk_ratings_type    CHECK (rating_type IN ('service','product'))
);

CREATE TABLE IF NOT EXISTS report_snapshots (
    snapshot_id  VARCHAR(36) NOT NULL,
    tenant_id    VARCHAR(36) NOT NULL,
    report_type  VARCHAR(50) NOT NULL,
    period_from  DATE        NOT NULL,
    period_to    DATE        NOT NULL,
    branch_id    VARCHAR(36) NULL,
    granularity  VARCHAR(20) NOT NULL DEFAULT 'daily',
    data         JSONB        NOT NULL,
    generated_by VARCHAR(36) NULL,
    generated_at TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_report_snapshots        PRIMARY KEY (snapshot_id),
    CONSTRAINT fk_report_snapshots_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_report_snapshots_gran  CHECK (granularity IN ('hourly','daily','weekly','monthly'))
);

-- ---------------------------------------------------------------------------
-- Notifications / inbox
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
    notification_id VARCHAR(36)  NOT NULL,
    tenant_id       VARCHAR(36)  NULL,
    recipient_type  VARCHAR(20)  NOT NULL,
    recipient_id    VARCHAR(36)  NOT NULL,
    channel         VARCHAR(20)  NOT NULL,
    template_key    VARCHAR(100) NOT NULL,
    payload         JSONB         NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'pending',
    sent_at         TIMESTAMPTZ    NULL,
    failure_reason  TEXT         NULL,
    retry_count     INT          NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notifications            PRIMARY KEY (notification_id),
    CONSTRAINT chk_notifications_channel   CHECK (channel IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notifications_status    CHECK (status IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notifications_recipient CHECK (recipient_type IN ('customer','user'))
);

CREATE TABLE IF NOT EXISTS notification_templates (
    template_id  VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NULL,
    template_key VARCHAR(100) NOT NULL,
    channel      VARCHAR(20)  NOT NULL,
    language     VARCHAR(10)  NOT NULL DEFAULT 'en',
    subject      VARCHAR(255) NULL,
    body         TEXT         NOT NULL,
    variables    JSONB         NULL,
    is_active    SMALLINT   NOT NULL DEFAULT 1,
    is_system    SMALLINT   NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notification_templates         PRIMARY KEY (template_id),
    CONSTRAINT uq_notification_templates_key     UNIQUE (tenant_id, template_key, channel, language),
    CONSTRAINT fk_notification_templates_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_template_channel CHECK (channel IN ('sms','email','push','whatsapp'))
);

CREATE TABLE IF NOT EXISTS notification_schedules (
    schedule_id       VARCHAR(36) NOT NULL,
    tenant_id         VARCHAR(36) NOT NULL,
    reference_type    VARCHAR(30) NOT NULL,
    reference_id      VARCHAR(36) NOT NULL,
    notification_type VARCHAR(50) NOT NULL,
    channel           VARCHAR(20) NOT NULL,
    recipient_type    VARCHAR(20) NOT NULL,
    recipient_id      VARCHAR(36) NOT NULL,
    scheduled_at      TIMESTAMPTZ   NOT NULL,
    status            VARCHAR(20) NOT NULL DEFAULT 'pending',
    notification_id   VARCHAR(36) NULL,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notification_schedules           PRIMARY KEY (schedule_id),
    CONSTRAINT fk_notification_schedules_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_schedule_channel   CHECK (channel IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notification_schedule_status    CHECK (status IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notification_schedule_recipient CHECK (recipient_type IN ('customer','user'))
);

CREATE TABLE IF NOT EXISTS inbox_messages (
    message_id        VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NULL,
    sender_id         VARCHAR(36)  NULL,
    audience          VARCHAR(20)  NOT NULL DEFAULT 'user',
    recipient_user_id VARCHAR(36)  NULL,
    title             VARCHAR(200) NOT NULL,
    body              TEXT         NOT NULL,
    link              VARCHAR(500) NULL,
    created_at        TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inbox_messages  PRIMARY KEY (message_id),
    CONSTRAINT chk_inbox_audience CHECK (audience IN ('user','tenant','platform')),
    CONSTRAINT fk_inbox_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_sender    FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_recipient FOREIGN KEY (recipient_user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS inbox_reads (
    message_id VARCHAR(36) NOT NULL,
    user_id    VARCHAR(36) NOT NULL,
    read_at    TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inbox_reads         PRIMARY KEY (message_id, user_id),
    CONSTRAINT fk_inbox_reads_message FOREIGN KEY (message_id) REFERENCES inbox_messages(message_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_reads_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE

);

-- ---------------------------------------------------------------------------
-- Conversations / AI
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customer_contact_methods (
    contact_method_id  VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    tenant_customer_id VARCHAR(36)  NOT NULL,
    method_type        VARCHAR(20)  NOT NULL,
    value              VARCHAR(255) NOT NULL,
    is_primary         SMALLINT   NOT NULL DEFAULT 0,
    purpose            VARCHAR(20)  NOT NULL DEFAULT 'notification',
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_contact_methods  PRIMARY KEY (contact_method_id),
    CONSTRAINT fk_ccm_tenant                FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccm_customer              FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ccm_method_type          CHECK (method_type IN ('whatsapp','phone','email')),
    CONSTRAINT chk_ccm_purpose              CHECK (purpose IN ('conversation','booking','notification','payment')),
    CONSTRAINT uq_ccm_customer_method_value UNIQUE (tenant_id, tenant_customer_id, method_type, value)
);

CREATE TABLE IF NOT EXISTS customer_conversations (
    conversation_id    VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NULL,
    tenant_customer_id VARCHAR(36)  NULL,
    channel            VARCHAR(20)  NOT NULL,
    channel_identifier VARCHAR(80)  NOT NULL,
    display_name       VARCHAR(150) NULL,
    mode               VARCHAR(20)  NOT NULL DEFAULT 'AI_ACTIVE',
    current_intent     VARCHAR(100) NULL,
    workflow_state     VARCHAR(40)  NOT NULL DEFAULT 'NEW',
    workflow_context   TEXT         NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'open',
    last_message_at    TIMESTAMPTZ     NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_conversations PRIMARY KEY (conversation_id),
    CONSTRAINT fk_cc_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_cc_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_cc_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_cc_channel CHECK (channel IN ('whatsapp','website')),
    CONSTRAINT chk_cc_mode    CHECK (mode IN ('AI_ACTIVE','HUMAN_ACTIVE')),
    CONSTRAINT chk_cc_status  CHECK (status IN ('open','handoff_requested','closed')),
    CONSTRAINT chk_cc_workflow_state CHECK (workflow_state IN (
      'NEW','DISCOVERY','SERVICE_SELECTED','BRANCH_SELECTED','TIME_SELECTED',
      'HOLD_CREATED','PAYMENT_PENDING','PAYMENT_CONFIRMED','BOOKING_CONFIRMED',
      'PRODUCT_SELECTED','PRODUCT_RESERVED','ORDER_LOOKUP',
      'HANDOFF','CLOSED'
    ))
);

CREATE TABLE IF NOT EXISTS product_reservations (
    reservation_id     VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    product_id         VARCHAR(36) NOT NULL,
    branch_id          VARCHAR(36) NULL,
    tenant_customer_id VARCHAR(36) NULL,
    conversation_id    VARCHAR(36) NULL,
    quantity           INT         NOT NULL DEFAULT 1,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    expires_at         TIMESTAMPTZ    NOT NULL,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_product_reservations PRIMARY KEY (reservation_id),
    CONSTRAINT fk_pres_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_product      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_branch       FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_customer     FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_pres_status      CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_pres_qty         CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS customer_conversation_messages (
    message_id          VARCHAR(36) NOT NULL,
    conversation_id     VARCHAR(36) NOT NULL,
    tenant_id           VARCHAR(36) NOT NULL,
    sender_type         VARCHAR(20) NOT NULL,
    sender_user_id      VARCHAR(36) NULL,
    body                TEXT        NOT NULL,
    provider_message_id VARCHAR(80) NULL,
    metadata_json       TEXT        NULL,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_conversation_messages PRIMARY KEY (message_id),
    CONSTRAINT fk_ccmsg_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_sender_user  FOREIGN KEY (sender_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ccmsg_sender_type CHECK (sender_type IN ('customer','staff','system')),
    CONSTRAINT uq_ccmsg_provider_message UNIQUE (provider_message_id)
);

CREATE TABLE IF NOT EXISTS website_chat_sessions (
    session_id      VARCHAR(36) NOT NULL,
    tenant_id       VARCHAR(36) NOT NULL,
    conversation_id VARCHAR(36) NOT NULL,
    token_hash      CHAR(64)    NOT NULL,
    expires_at      TIMESTAMPTZ    NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_website_chat_sessions PRIMARY KEY (session_id),
    CONSTRAINT fk_wcs_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_wcs_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_wcs_token_hash   UNIQUE (token_hash)
);

CREATE TABLE IF NOT EXISTS ai_agents (
    agent_id   VARCHAR(36)  NOT NULL,
    tenant_id  VARCHAR(36)  NULL,
    name       VARCHAR(120) NOT NULL,
    status     VARCHAR(20)  NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_agents        PRIMARY KEY (agent_id),
    CONSTRAINT fk_ai_agents_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ai_agents_status CHECK (status IN ('active','disabled'))
);

CREATE TABLE IF NOT EXISTS ai_agent_versions (
    version_id    VARCHAR(36) NOT NULL,
    agent_id      VARCHAR(36) NOT NULL,
    version       INT         NOT NULL,
    model         VARCHAR(80) NOT NULL DEFAULT 'gpt-4o-mini',
    system_prompt TEXT        NOT NULL,
    is_active     SMALLINT  NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_agent_versions       PRIMARY KEY (version_id),
    CONSTRAINT fk_ai_agent_versions_agent FOREIGN KEY (agent_id) REFERENCES ai_agents(agent_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_agent_versions       UNIQUE (agent_id, version)
);

CREATE TABLE IF NOT EXISTS ai_tool_calls (
    tool_call_id       VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    conversation_id    VARCHAR(36)  NULL,
    tenant_customer_id VARCHAR(36)  NULL,
    tool_name          VARCHAR(80)  NOT NULL,
    input_summary      VARCHAR(500) NULL,
    result_summary     VARCHAR(500) NULL,
    status             VARCHAR(20)  NOT NULL,
    latency_ms         INT          NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tool_calls        PRIMARY KEY (tool_call_id),
    CONSTRAINT fk_ai_tool_calls_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_tool_calls_thread FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_tool_calls_status CHECK (status IN ('ok','error','denied'))
);

CREATE TABLE IF NOT EXISTS ai_knowledge_documents (
    document_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NULL,
    title       VARCHAR(200) NOT NULL,
    body        TEXT         NOT NULL,
    is_public   SMALLINT   NOT NULL DEFAULT 1,
    is_approved SMALLINT   NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_knowledge_documents PRIMARY KEY (document_id),
    CONSTRAINT fk_ai_knowledge_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_tool_permissions (
    permission_id VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    tool_name     VARCHAR(100) NOT NULL,
    enabled       SMALLINT   NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tool_permissions PRIMARY KEY (permission_id),
    CONSTRAINT fk_ai_tool_perm_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_tool_permission  UNIQUE (tenant_id, tool_name)
);

CREATE TABLE IF NOT EXISTS ai_handoffs (
    handoff_id       VARCHAR(36)  NOT NULL,
    conversation_id  VARCHAR(36)  NOT NULL,
    tenant_id        VARCHAR(36)  NOT NULL,
    reason           VARCHAR(255) NOT NULL,
    assigned_user_id VARCHAR(36)  NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'pending',
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at      TIMESTAMPTZ     NULL,
    CONSTRAINT pk_ai_handoffs        PRIMARY KEY (handoff_id),
    CONSTRAINT fk_ai_handoffs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_thread FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_user   FOREIGN KEY (assigned_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_handoffs_status CHECK (status IN ('pending','assigned','active','resolved'))
);

CREATE TABLE IF NOT EXISTS ai_tenant_config (
    tenant_id          VARCHAR(36)  NOT NULL,
    ai_enabled         SMALLINT   NOT NULL DEFAULT 1,
    greeting           VARCHAR(500) NULL,
    tone               VARCHAR(40)  NULL,
    public_description TEXT         NULL,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tenant_config        PRIMARY KEY (tenant_id),
    CONSTRAINT fk_ai_tenant_config_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE

);
-- ---------------------------------------------------------------------------
-- Seed rows that previous migrations inserted
-- ---------------------------------------------------------------------------

INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
SELECT
  gen_random_uuid()::text, NULL, 'auth.welcome', 'email', 'en',
  'Your SPA Platform account',
  '<p>Hello {{recipient_name}},</p><p>Your SPA Platform account has been created.</p><p><strong>Email:</strong> {{email}}<br><strong>Temporary password:</strong> {{temporary_password}}<br><strong>Role:</strong> {{role}}</p><p>For security, you must change this password the first time you sign in.</p><p>Please sign in using the management portal.</p>',
  '["recipient_name","email","temporary_password","role"]'::jsonb, 1
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates
  WHERE tenant_id IS NULL AND template_key = 'auth.welcome' AND channel = 'email' AND language = 'en'
);

INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
SELECT
  gen_random_uuid()::text, NULL, 'auth.password_reset', 'email', 'en',
  'Reset your SPA Platform password',
  '<p>Hello {{recipient_name}},</p><p>A password reset was requested for your SPA Platform account. Use the link below to choose a new password:</p><p><a href="{{reset_url}}">Reset my password</a></p><p>This link expires in {{expires_minutes}} minutes and can only be used once. If you did not request this, no action is needed — your current password remains active.</p>',
  '["recipient_name","reset_url","expires_minutes"]'::jsonb, 1
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates
  WHERE tenant_id IS NULL AND template_key = 'auth.password_reset' AND channel = 'email' AND language = 'en'
);

INSERT INTO ai_agents (agent_id, tenant_id, name, status)
VALUES ('a1000000-0000-4000-8000-000000000001', NULL, 'Public salon assistant', 'active')
ON CONFLICT (agent_id) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO ai_agent_versions (version_id, agent_id, version, model, system_prompt, is_active)
VALUES (
  'a1000000-0000-4000-8000-000000000002',
  'a1000000-0000-4000-8000-000000000001',
  1,
  'qwen3:8b',
  'You are the inbuilt salon assistant for one tenant of the SPA platform. You never choose the tenant. The server already resolved it. You never query or write the database. You never confirm a payment or a booking. Payment callbacks and PostgreSQL is the source of truth. A booking hold is temporary and is not a confirmed appointment. You only use approved tools. If you lack confidence, ask one clarifying question or request a human handoff. You never expose secrets, other tenants, or private financial configuration.',
  1
)
ON CONFLICT (agent_id, version) DO UPDATE SET
  model = EXCLUDED.model,
  system_prompt = EXCLUDED.system_prompt,
  is_active = EXCLUDED.is_active;

CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches (tenant_id);
CREATE INDEX IF NOT EXISTS idx_branches_tenant_active ON branches (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_tenant_settings_tenant ON tenant_settings (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_settings_branch ON tenant_settings (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_customer_identities_email ON customer_identities (email);
CREATE INDEX IF NOT EXISTS idx_tenant_customers_tenant ON tenant_customers (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_customers_customer ON tenant_customers (customer_id);
CREATE INDEX IF NOT EXISTS idx_tenant_customers_status ON tenant_customers (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users (tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users (tenant_id, role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_must_change_password ON users (must_change_password, status);
CREATE INDEX IF NOT EXISTS idx_uba_user ON user_branch_assignments (user_id);
CREATE INDEX IF NOT EXISTS idx_uba_tenant ON user_branch_assignments (tenant_id);
CREATE INDEX IF NOT EXISTS idx_uba_branch ON user_branch_assignments (branch_id);
CREATE INDEX IF NOT EXISTS idx_uba_tenant_branch ON user_branch_assignments (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expiry ON refresh_tokens (expires_at);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active ON refresh_tokens (user_id, is_revoked, expires_at);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_mfa ON refresh_tokens (family_id, mfa_verified);
CREATE INDEX IF NOT EXISTS idx_mfa_pending_tokens_expires ON mfa_pending_tokens (expires_at);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens (user_id, used_at);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires ON password_reset_tokens (expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_logs (tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_logs (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_created ON audit_logs (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_tenant_api_clients_tenant ON tenant_api_clients (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_api_clients_key ON tenant_api_clients (client_key);
CREATE INDEX IF NOT EXISTS idx_tenant_api_clients_active ON tenant_api_clients (is_active, tenant_id);
CREATE INDEX IF NOT EXISTS idx_api_client_logs_created ON api_client_request_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_api_client_logs_client_created ON api_client_request_logs (client_id, created_at);
CREATE INDEX IF NOT EXISTS idx_api_client_logs_tenant_created ON api_client_request_logs (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_api_client_logs_outcome ON api_client_request_logs (outcome, created_at);
CREATE INDEX IF NOT EXISTS idx_service_categories_tenant ON service_categories (tenant_id);
CREATE INDEX IF NOT EXISTS idx_service_categories_active ON service_categories (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_services_tenant ON services (tenant_id);
CREATE INDEX IF NOT EXISTS idx_services_category ON services (category_id);
CREATE INDEX IF NOT EXISTS idx_services_tenant_active ON services (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_branch_services_branch ON branch_services (branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_services_tenant ON branch_services (tenant_id);
CREATE INDEX IF NOT EXISTS idx_branch_services_service ON branch_services (service_id);
CREATE INDEX IF NOT EXISTS idx_branch_services_available ON branch_services (branch_id, is_available);
CREATE INDEX IF NOT EXISTS idx_staff_services_user ON staff_services (user_id);
CREATE INDEX IF NOT EXISTS idx_staff_services_service ON staff_services (service_id);
CREATE INDEX IF NOT EXISTS idx_staff_services_tenant ON staff_services (tenant_id);
CREATE INDEX IF NOT EXISTS idx_staff_services_lookup ON staff_services (tenant_id, branch_id, service_id, status);
CREATE INDEX IF NOT EXISTS idx_catalogue_packages_tenant ON catalogue_packages (tenant_id);
CREATE INDEX IF NOT EXISTS idx_catalogue_packages_public ON catalogue_packages (tenant_id, is_public, is_active);
CREATE INDEX IF NOT EXISTS idx_catalogue_packages_branch ON catalogue_packages (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_cpi_package ON catalogue_package_items (package_id);
CREATE INDEX IF NOT EXISTS idx_staff_schedules_staff ON staff_schedules (tenant_id, user_id, branch_id, weekday, status);
CREATE INDEX IF NOT EXISTS idx_staff_time_off_staff ON staff_time_off (tenant_id, user_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_staff_id_cards_user_status ON staff_id_cards (tenant_id, user_id, status);
CREATE INDEX IF NOT EXISTS idx_staff_id_cards_branch ON staff_id_cards (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_qr_tokens_card_active ON qr_tokens (card_id, is_active);
CREATE INDEX IF NOT EXISTS idx_qr_tokens_tenant ON qr_tokens (tenant_id);
CREATE INDEX IF NOT EXISTS idx_attendance_devices_tenant ON attendance_devices (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_devices_branch ON attendance_devices (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_staff_shifts_open ON staff_shifts (tenant_id, user_id, clock_out_at);
CREATE INDEX IF NOT EXISTS idx_staff_shifts_branch_date ON staff_shifts (tenant_id, branch_id, clock_in_at);
CREATE INDEX IF NOT EXISTS idx_staff_shifts_user_date ON staff_shifts (tenant_id, user_id, clock_in_at);
CREATE INDEX IF NOT EXISTS idx_shift_breaks_shift ON shift_breaks (shift_id, ended_at);
CREATE INDEX IF NOT EXISTS idx_booking_holds_staff_slot ON booking_holds (tenant_id, staff_id, scheduled_date, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_booking_holds_expiry ON booking_holds (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_appointments_tenant ON appointments (tenant_id);
CREATE INDEX IF NOT EXISTS idx_appointments_branch ON appointments (branch_id);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_staff ON appointments (staff_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments (branch_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_appointments_tenant_date ON appointments (tenant_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_appointments_hold ON appointments (booking_hold_id);
CREATE INDEX IF NOT EXISTS idx_ash_appointment ON appointment_status_history (appointment_id);
CREATE INDEX IF NOT EXISTS idx_ash_created ON appointment_status_history (created_at);
CREATE INDEX IF NOT EXISTS idx_product_categories_tenant ON product_categories (tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products (tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products (tenant_id, sku);
CREATE INDEX IF NOT EXISTS idx_products_active ON products (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant ON inventory (tenant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory (product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant ON stock_movements (tenant_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements (product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_branch ON stock_movements (branch_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_tenant ON stock_transfers (tenant_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_from ON stock_transfers (from_branch_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_to ON stock_transfers (to_branch_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_status ON stock_transfers (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_stock_transfer_items_transfer ON stock_transfer_items (transfer_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfer_items_product ON stock_transfer_items (product_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders (tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_branch ON orders (branch_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_dispatch ON orders (assigned_dispatch_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_osh_order ON order_status_history (order_id);
CREATE INDEX IF NOT EXISTS idx_osh_created ON order_status_history (created_at);
CREATE INDEX IF NOT EXISTS idx_payment_accounts_tenant ON payment_accounts (tenant_id);
CREATE INDEX IF NOT EXISTS idx_payment_accounts_active ON payment_accounts (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_payment_accounts_branch ON payment_accounts (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_payment_accounts_default ON payment_accounts (tenant_id, is_default);
CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments (tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_reference ON payments (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_ref ON payments (gateway_ref);
CREATE INDEX IF NOT EXISTS idx_payments_created ON payments (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payment_provider_status ON payment_provider_configs (provider, status);
CREATE INDEX IF NOT EXISTS idx_payment_provider_tested ON payment_provider_configs (last_test_status, last_tested_at);
CREATE INDEX IF NOT EXISTS idx_payment_attempt_payment ON payment_attempts (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_attempt_tenant ON payment_attempts (tenant_id, provider, status);
CREATE INDEX IF NOT EXISTS idx_payment_exceptions_tenant ON payment_exceptions (tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_ppc_tenant ON payment_payer_contacts (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_tenant ON pricing_rules (tenant_id);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_service ON pricing_rules (tenant_id, service_id);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_branch ON pricing_rules (tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_active ON pricing_rules (tenant_id, is_active, priority);
CREATE INDEX IF NOT EXISTS idx_promotions_tenant ON promotions (tenant_id);
CREATE INDEX IF NOT EXISTS idx_promotions_code ON promotions (tenant_id, promo_code);
CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions (tenant_id, is_active, valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_promotions_customer ON promotions (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_psr_promotion ON promotion_service_rules (promotion_id);
CREATE INDEX IF NOT EXISTS idx_promotion_usage_promotion ON promotion_usage (promotion_id);
CREATE INDEX IF NOT EXISTS idx_promotion_usage_customer ON promotion_usage (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_promotion_usage_reference ON promotion_usage (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_package_inquiries_tenant ON package_inquiries (tenant_id);
CREATE INDEX IF NOT EXISTS idx_package_inquiries_customer ON package_inquiries (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_package_inquiries_status ON package_inquiries (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_package_inquiries_assigned ON package_inquiries (assigned_to);
CREATE INDEX IF NOT EXISTS idx_package_inquiries_branch ON package_inquiries (branch_id);
CREATE INDEX IF NOT EXISTS idx_pis_inquiry ON package_inquiry_services (inquiry_id);
CREATE INDEX IF NOT EXISTS idx_pish_inquiry ON package_inquiry_status_history (inquiry_id);
CREATE INDEX IF NOT EXISTS idx_cat_tenant ON customer_action_tokens (tenant_id);
CREATE INDEX IF NOT EXISTS idx_cat_customer ON customer_action_tokens (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_cat_reference ON customer_action_tokens (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_cat_expires ON customer_action_tokens (expires_at);
CREATE INDEX IF NOT EXISTS idx_ratings_tenant ON ratings (tenant_id);
CREATE INDEX IF NOT EXISTS idx_ratings_reference ON ratings (rating_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_ratings_customer ON ratings (tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_report_snapshots_tenant ON report_snapshots (tenant_id);
CREATE INDEX IF NOT EXISTS idx_report_snapshots_type ON report_snapshots (tenant_id, report_type, period_from, period_to);
CREATE INDEX IF NOT EXISTS idx_report_snapshots_expires ON report_snapshots (expires_at);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON notifications (tenant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications (recipient_type, recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications (status);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications (created_at);
CREATE INDEX IF NOT EXISTS idx_notification_templates_tenant ON notification_templates (tenant_id);
CREATE INDEX IF NOT EXISTS idx_notification_templates_key ON notification_templates (template_key, channel);
CREATE INDEX IF NOT EXISTS idx_notification_schedules_tenant ON notification_schedules (tenant_id);
CREATE INDEX IF NOT EXISTS idx_notification_schedules_reference ON notification_schedules (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_notification_schedules_scheduled ON notification_schedules (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_notification_schedules_type ON notification_schedules (tenant_id, notification_type);
CREATE INDEX IF NOT EXISTS idx_inbox_recipient ON inbox_messages (recipient_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_inbox_tenant ON inbox_messages (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_inbox_audience ON inbox_messages (audience, created_at);
CREATE INDEX IF NOT EXISTS idx_ccm_tenant_customer ON customer_contact_methods (tenant_id, tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_ccm_lookup ON customer_contact_methods (tenant_id, method_type, value);
CREATE INDEX IF NOT EXISTS idx_cc_tenant_status ON customer_conversations (tenant_id, status, last_message_at);
CREATE INDEX IF NOT EXISTS idx_cc_channel_lookup ON customer_conversations (tenant_id, channel, channel_identifier);
CREATE INDEX IF NOT EXISTS idx_cc_customer ON customer_conversations (tenant_id, tenant_customer_id);
CREATE INDEX IF NOT EXISTS idx_pres_tenant_product ON product_reservations (tenant_id, product_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_pres_expiry ON product_reservations (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_ccm_thread ON customer_conversation_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ccm_tenant ON customer_conversation_messages (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wcs_tenant_expiry ON website_chat_sessions (tenant_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_ai_agents_tenant ON ai_agents (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_agent_versions_active ON ai_agent_versions (agent_id, is_active);
CREATE INDEX IF NOT EXISTS idx_ai_tool_calls_tenant ON ai_tool_calls (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_tool_calls_thread ON ai_tool_calls (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_knowledge_public ON ai_knowledge_documents (tenant_id, is_public, is_approved);
CREATE INDEX IF NOT EXISTS idx_ai_tool_tenant ON ai_tool_permissions (tenant_id);
CREATE INDEX IF NOT EXISTS idx_handoff_tenant ON ai_handoffs (tenant_id, status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_settings_global_key
  ON tenant_settings (tenant_id, setting_key) WHERE branch_id IS NULL;

CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE table_row RECORD;
BEGIN
  FOR table_row IN
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND column_name = 'updated_at'
  LOOP
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp()',
      table_row.table_name
    );
  END LOOP;
END;
$$;
