-- Squashed schema for a fresh database (hosting / empty MySQL).
-- This is the end state of the previous 001–046 migrations.
-- Historical files live in migrations/legacy/ and are not applied by npm run migrate.
--
-- Existing local databases that already ran 001–046 should NOT re-run this on top
-- expecting ALTERs. For a new host database, run: npm run migrate

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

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
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenants      PRIMARY KEY (tenant_id),
    CONSTRAINT uq_tenants_slug UNIQUE KEY (slug),
    CONSTRAINT chk_tenant_status CHECK (status IN ('trial','active','suspended','closed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    opening_hours             JSON         NULL,
    timezone                  VARCHAR(50)  NOT NULL DEFAULT 'Africa/Nairobi',
    min_advance_notice_hours  INT          NOT NULL DEFAULT 2,
    max_advance_booking_days  INT          NOT NULL DEFAULT 90,
    cancellation_window_hours INT          NOT NULL DEFAULT 24,
    is_active                 TINYINT(1)   NOT NULL DEFAULT 1,
    is_public                 TINYINT(1)   NOT NULL DEFAULT 1,
    created_at                TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_branches        PRIMARY KEY (branch_id),
    CONSTRAINT fk_branches_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_branch_type    CHECK (location_type IN ('main','branch','warehouse')),
    INDEX idx_branches_tenant (tenant_id),
    INDEX idx_branches_tenant_active (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_settings (
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    description   VARCHAR(500) NULL,
    is_secret     TINYINT(1)   NOT NULL DEFAULT 0,
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_platform_settings PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tenant_settings (
    setting_id    VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    branch_id     VARCHAR(36)  NULL,
    setting_key   VARCHAR(150) NOT NULL,
    setting_value TEXT         NOT NULL,
    updated_by    VARCHAR(36)  NULL,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_settings        PRIMARY KEY (setting_id),
    CONSTRAINT uq_tenant_settings_key    UNIQUE KEY (tenant_id, branch_id, setting_key),
    CONSTRAINT fk_tenant_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_settings_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_tenant_settings_tenant (tenant_id),
    INDEX idx_tenant_settings_branch (tenant_id, branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customer_identities (
    customer_id    VARCHAR(36)  NOT NULL,
    name           VARCHAR(150) NOT NULL,
    email          VARCHAR(150) NULL,
    phone          VARCHAR(20)  NOT NULL,
    phone_verified TINYINT(1)   NOT NULL DEFAULT 0,
    email_verified TINYINT(1)   NOT NULL DEFAULT 0,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_identities       PRIMARY KEY (customer_id),
    CONSTRAINT uq_customer_identities_phone UNIQUE KEY (phone),
    INDEX idx_customer_identities_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tenant_customers (
    tenant_customer_id VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    customer_id        VARCHAR(36) NOT NULL,
    marketing_consent  TINYINT(1)  NOT NULL DEFAULT 0,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    first_visit_at     DATETIME    NULL,
    last_visit_at      DATETIME    NULL,
    notes              TEXT        NULL,
    created_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_customers          PRIMARY KEY (tenant_customer_id),
    CONSTRAINT uq_tenant_customers_pair     UNIQUE KEY (tenant_id, customer_id),
    CONSTRAINT fk_tenant_customers_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_tenant_customers_customer FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_tenant_customer_status   CHECK (status IN ('active','blocked','deleted')),
    INDEX idx_tenant_customers_tenant (tenant_id),
    INDEX idx_tenant_customers_customer (customer_id),
    INDEX idx_tenant_customers_status (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    totp_enabled          TINYINT(1)   NOT NULL DEFAULT 0,
    totp_verified_at      TIMESTAMP    NULL,
    failed_login_attempts INT          NOT NULL DEFAULT 0,
    locked_until          TIMESTAMP    NULL,
    last_login_at         TIMESTAMP    NULL,
    password_changed_at   TIMESTAMP    NULL,
    must_change_password  TINYINT(1)   NOT NULL DEFAULT 0,
    email_verified        TINYINT(1)   NOT NULL DEFAULT 0,
    created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by            VARCHAR(36)  NULL,
    CONSTRAINT pk_users         PRIMARY KEY (user_id),
    CONSTRAINT uq_users_email   UNIQUE KEY (email),
    CONSTRAINT fk_users_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_users_role   CHECK (role IN ('system_admin','owner','manager','dispatch_officer','staff')),
    CONSTRAINT chk_users_status CHECK (status IN ('active','inactive','suspended')),
    CONSTRAINT chk_users_tenant_role CHECK (
        (role = 'system_admin' AND tenant_id IS NULL)
        OR (role != 'system_admin' AND tenant_id IS NOT NULL)
    ),
    INDEX idx_users_tenant (tenant_id),
    INDEX idx_users_tenant_role (tenant_id, role),
    INDEX idx_users_status (tenant_id, status),
    INDEX idx_users_email (email),
    INDEX idx_users_must_change_password (must_change_password, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_branch_assignments (
    assignment_id VARCHAR(36) NOT NULL,
    user_id       VARCHAR(36) NOT NULL,
    tenant_id     VARCHAR(36) NOT NULL,
    branch_id     VARCHAR(36) NOT NULL,
    assigned_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by   VARCHAR(36) NULL,
    CONSTRAINT pk_user_branch_assignments      PRIMARY KEY (assignment_id),
    CONSTRAINT uq_user_branch_assignments_pair UNIQUE KEY (user_id, branch_id),
    CONSTRAINT fk_uba_user   FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_uba_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_uba_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_uba_user (user_id),
    INDEX idx_uba_tenant (tenant_id),
    INDEX idx_uba_branch (branch_id),
    INDEX idx_uba_tenant_branch (tenant_id, branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_id     VARCHAR(36)  NOT NULL,
    user_id      VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NULL,
    token_hash   VARCHAR(255) NOT NULL,
    family_id    VARCHAR(36)  NOT NULL,
    is_revoked   TINYINT(1)   NOT NULL DEFAULT 0,
    mfa_verified TINYINT(1)   NOT NULL DEFAULT 0,
    ip_address   VARCHAR(45)  NULL,
    user_agent   VARCHAR(500) NULL,
    expires_at   TIMESTAMP    NOT NULL,
    used_at      TIMESTAMP    NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_refresh_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_refresh_tokens_hash UNIQUE KEY (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_refresh_tokens_user (user_id),
    INDEX idx_refresh_tokens_family (family_id),
    INDEX idx_refresh_tokens_expiry (expires_at),
    INDEX idx_refresh_tokens_user_active (user_id, is_revoked, expires_at),
    INDEX idx_refresh_tokens_family_mfa (family_id, mfa_verified)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mfa_pending_tokens (
    token_id   VARCHAR(36)  NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    user_id    VARCHAR(36)  NOT NULL,
    expires_at TIMESTAMP    NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_mfa_pending_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_mfa_pending_tokens_user UNIQUE KEY (user_id),
    CONSTRAINT uq_mfa_pending_tokens_hash UNIQUE KEY (token_hash),
    CONSTRAINT fk_mfa_pending_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_mfa_pending_tokens_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_id     VARCHAR(36)  NOT NULL,
    user_id      VARCHAR(36)  NOT NULL,
    token_hash   VARCHAR(255) NOT NULL,
    expires_at   TIMESTAMP    NOT NULL,
    used_at      TIMESTAMP    NULL,
    requested_ip VARCHAR(45)  NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_password_reset_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_password_reset_tokens_hash UNIQUE KEY (token_hash),
    CONSTRAINT fk_password_reset_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_password_reset_tokens_user (user_id, used_at),
    INDEX idx_password_reset_tokens_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    CONSTRAINT pk_audit_logs    PRIMARY KEY (audit_id),
    CONSTRAINT chk_audit_status CHECK (status IN ('success','failure')),
    INDEX idx_audit_actor (actor_id),
    INDEX idx_audit_tenant (tenant_id),
    INDEX idx_audit_action (action),
    INDEX idx_audit_target (target_type, target_id),
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_tenant_created (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    scopes             JSON         NULL,
    is_active          TINYINT(1)   NOT NULL DEFAULT 1,
    revoked_at         TIMESTAMP    NULL,
    last_used_at       TIMESTAMP    NULL,
    created_by         VARCHAR(36)  NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_tenant_api_clients        PRIMARY KEY (client_id),
    CONSTRAINT uq_tenant_api_clients_key    UNIQUE KEY (client_key),
    CONSTRAINT fk_tenant_api_clients_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_tenant_api_clients_tenant (tenant_id),
    INDEX idx_tenant_api_clients_key (client_key),
    INDEX idx_tenant_api_clients_active (is_active, tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    missing_scopes JSON         NULL,
    ip_address     VARCHAR(45)  NULL,
    user_agent     VARCHAR(500) NULL,
    origin         VARCHAR(255) NULL,
    request_id     VARCHAR(36)  NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_api_client_request_logs PRIMARY KEY (log_id),
    CONSTRAINT chk_api_client_request_outcome CHECK (outcome IN ('success','auth_failed','forbidden','not_found','client_error','error')),
    CONSTRAINT fk_api_client_request_logs_client FOREIGN KEY (client_id) REFERENCES tenant_api_clients(client_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_api_client_request_logs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_api_client_logs_created (created_at),
    INDEX idx_api_client_logs_client_created (client_id, created_at),
    INDEX idx_api_client_logs_tenant_created (tenant_id, created_at),
    INDEX idx_api_client_logs_outcome (outcome, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS service_categories (
    category_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    name          VARCHAR(150) NOT NULL,
    description   TEXT         NULL,
    display_order INT          NOT NULL DEFAULT 0,
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_service_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_service_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_service_categories_tenant (tenant_id),
    INDEX idx_service_categories_active (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
    service_id       VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    category_id      VARCHAR(36)   NULL,
    name             VARCHAR(150)  NOT NULL,
    description      TEXT          NULL,
    image_url        MEDIUMTEXT    NULL,
    duration_minutes INT           NOT NULL DEFAULT 60,
    base_price       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    deposit_required TINYINT(1)    NOT NULL DEFAULT 0,
    deposit_amount   DECIMAL(10,2) NULL,
    is_active        TINYINT(1)    NOT NULL DEFAULT 1,
    display_order    INT           NOT NULL DEFAULT 0,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_services          PRIMARY KEY (service_id),
    CONSTRAINT fk_services_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories(category_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_services_tenant (tenant_id),
    INDEX idx_services_category (category_id),
    INDEX idx_services_tenant_active (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branch_services (
    branch_service_id VARCHAR(36)   NOT NULL,
    branch_id         VARCHAR(36)   NOT NULL,
    tenant_id         VARCHAR(36)   NOT NULL,
    service_id        VARCHAR(36)   NOT NULL,
    custom_price      DECIMAL(10,2) NULL,
    custom_duration   INT           NULL,
    is_available      TINYINT(1)    NOT NULL DEFAULT 1,
    created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_branch_services         PRIMARY KEY (branch_service_id),
    CONSTRAINT uq_branch_services_pair    UNIQUE KEY (branch_id, service_id),
    CONSTRAINT fk_branch_services_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_branch_services_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_branch_services_branch (branch_id),
    INDEX idx_branch_services_tenant (tenant_id),
    INDEX idx_branch_services_service (service_id),
    INDEX idx_branch_services_available (branch_id, is_available)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_services (
    staff_service_id          VARCHAR(36)    NOT NULL,
    user_id                   VARCHAR(36)    NOT NULL,
    service_id                VARCHAR(36)    NOT NULL,
    tenant_id                 VARCHAR(36)    NOT NULL,
    branch_id                 VARCHAR(36)    NOT NULL,
    status                    VARCHAR(20)    NOT NULL DEFAULT 'active',
    duration_override_minutes INT            NULL,
    price_override_kes        DECIMAL(12,2)  NULL,
    created_at                TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_services               PRIMARY KEY (staff_service_id),
    CONSTRAINT uq_staff_services_assignment    UNIQUE (tenant_id, branch_id, user_id, service_id),
    CONSTRAINT fk_staff_services_user          FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_service       FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_tenant        FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_services_branch        FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_services_status       CHECK (status IN ('active','inactive')),
    INDEX idx_staff_services_user (user_id),
    INDEX idx_staff_services_service (service_id),
    INDEX idx_staff_services_tenant (tenant_id),
    INDEX idx_staff_services_lookup (tenant_id, branch_id, service_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS catalogue_packages (
    package_id       VARCHAR(36)   NOT NULL,
    tenant_id        VARCHAR(36)   NOT NULL,
    branch_id        VARCHAR(36)   NULL,
    name             VARCHAR(150)  NOT NULL,
    package_type     VARCHAR(50)   NOT NULL DEFAULT 'other',
    description      TEXT          NULL,
    image_url        MEDIUMTEXT    NULL,
    price            DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    duration_minutes INT           NULL,
    is_active        TINYINT(1)    NOT NULL DEFAULT 1,
    is_public        TINYINT(1)    NOT NULL DEFAULT 1,
    display_order    INT           NOT NULL DEFAULT 0,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_catalogue_packages        PRIMARY KEY (package_id),
    CONSTRAINT fk_catalogue_packages_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_catalogue_packages_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_catalogue_packages_tenant (tenant_id),
    INDEX idx_catalogue_packages_public (tenant_id, is_public, is_active),
    INDEX idx_catalogue_packages_branch (tenant_id, branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS catalogue_package_items (
    item_id    VARCHAR(36) NOT NULL,
    package_id VARCHAR(36) NOT NULL,
    service_id VARCHAR(36) NOT NULL,
    quantity   INT         NOT NULL DEFAULT 1,
    CONSTRAINT pk_catalogue_package_items      PRIMARY KEY (item_id),
    CONSTRAINT uq_catalogue_package_items_pair UNIQUE KEY (package_id, service_id),
    CONSTRAINT fk_cpi_package FOREIGN KEY (package_id) REFERENCES catalogue_packages(package_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cpi_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_cpi_package (package_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Staffing / attendance
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS staff_schedules (
    schedule_id VARCHAR(36) NOT NULL,
    tenant_id   VARCHAR(36) NOT NULL,
    branch_id   VARCHAR(36) NOT NULL,
    user_id     VARCHAR(36) NOT NULL,
    weekday     TINYINT     NOT NULL,
    start_time  TIME        NOT NULL,
    end_time    TIME        NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_schedules         PRIMARY KEY (schedule_id),
    CONSTRAINT uq_staff_schedules_slot    UNIQUE (tenant_id, branch_id, user_id, weekday, start_time),
    CONSTRAINT fk_staff_schedules_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_schedules_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_schedules_day    CHECK (weekday BETWEEN 0 AND 6),
    CONSTRAINT chk_staff_schedules_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_staff_schedules_span   CHECK (end_time > start_time),
    INDEX idx_staff_schedules_staff (tenant_id, user_id, branch_id, weekday, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_time_off (
    time_off_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NOT NULL,
    user_id     VARCHAR(36)  NOT NULL,
    branch_id   VARCHAR(36)  NULL,
    starts_at   DATETIME     NOT NULL,
    ends_at     DATETIME     NOT NULL,
    reason      VARCHAR(255) NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'active',
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_time_off         PRIMARY KEY (time_off_id),
    CONSTRAINT fk_staff_time_off_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_time_off_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_staff_time_off_span   CHECK (ends_at > starts_at),
    CONSTRAINT chk_staff_time_off_status CHECK (status IN ('active','cancelled')),
    INDEX idx_staff_time_off_staff (tenant_id, user_id, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_id_cards (
    card_id            VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    user_id            VARCHAR(36)  NOT NULL,
    branch_id          VARCHAR(36)  NULL,
    card_number        VARCHAR(32)  NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'active',
    issued_by          VARCHAR(36)  NULL,
    issued_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deactivated_at     TIMESTAMP    NULL,
    deactivated_reason VARCHAR(255) NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_id_cards         PRIMARY KEY (card_id),
    CONSTRAINT uq_staff_id_cards_number  UNIQUE KEY (tenant_id, card_number),
    CONSTRAINT fk_staff_id_cards_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_id_cards_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_id_cards_status CHECK (status IN ('active','inactive','lost','replaced')),
    INDEX idx_staff_id_cards_user_status (tenant_id, user_id, status),
    INDEX idx_staff_id_cards_branch (tenant_id, branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS qr_tokens (
    qr_token_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NOT NULL,
    card_id     VARCHAR(36)  NOT NULL,
    token_hash  VARCHAR(255) NOT NULL,
    purpose     VARCHAR(30)  NOT NULL DEFAULT 'staff_id',
    version     INT          NOT NULL DEFAULT 1,
    is_active   TINYINT(1)   NOT NULL DEFAULT 1,
    issued_by   VARCHAR(36)  NULL,
    rotated_at  TIMESTAMP    NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_qr_tokens        PRIMARY KEY (qr_token_id),
    CONSTRAINT uq_qr_tokens_hash   UNIQUE KEY (token_hash),
    CONSTRAINT fk_qr_tokens_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_qr_tokens_card   FOREIGN KEY (card_id) REFERENCES staff_id_cards(card_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_qr_tokens_purpose CHECK (purpose IN ('staff_id')),
    INDEX idx_qr_tokens_card_active (card_id, is_active),
    INDEX idx_qr_tokens_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    CONSTRAINT uq_attendance_devices_key    UNIQUE KEY (device_key),
    CONSTRAINT fk_attendance_devices_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_attendance_devices_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_attendance_devices_status CHECK (status IN ('active','revoked')),
    INDEX idx_attendance_devices_tenant (tenant_id, status),
    INDEX idx_attendance_devices_branch (tenant_id, branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_shifts (
    shift_id            VARCHAR(36)  NOT NULL,
    tenant_id           VARCHAR(36)  NOT NULL,
    branch_id           VARCHAR(36)  NOT NULL,
    user_id             VARCHAR(36)  NOT NULL,
    card_id             VARCHAR(36)  NULL,
    clock_in_at         TIMESTAMP    NOT NULL,
    clock_out_at        TIMESTAMP    NULL,
    duration_minutes    INT          NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'open',
    source              VARCHAR(20)  NOT NULL DEFAULT 'scan',
    clock_in_device_id  VARCHAR(36)  NULL,
    clock_out_device_id VARCHAR(36)  NULL,
    edited_by           VARCHAR(36)  NULL,
    edited_at           TIMESTAMP    NULL,
    edit_reason         VARCHAR(500) NULL,
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_staff_shifts            PRIMARY KEY (shift_id),
    CONSTRAINT fk_staff_shifts_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_user       FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_card       FOREIGN KEY (card_id) REFERENCES staff_id_cards(card_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_in_device  FOREIGN KEY (clock_in_device_id) REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_staff_shifts_out_device FOREIGN KEY (clock_out_device_id) REFERENCES attendance_devices(device_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_staff_shifts_status    CHECK (status IN ('open','closed','auto_closed','edited')),
    CONSTRAINT chk_staff_shifts_source    CHECK (source IN ('scan','manual','app')),
    INDEX idx_staff_shifts_open (tenant_id, user_id, clock_out_at),
    INDEX idx_staff_shifts_branch_date (tenant_id, branch_id, clock_in_at),
    INDEX idx_staff_shifts_user_date (tenant_id, user_id, clock_in_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shift_breaks (
    break_id   VARCHAR(36) NOT NULL,
    shift_id   VARCHAR(36) NOT NULL,
    break_type VARCHAR(20) NOT NULL,
    started_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at   TIMESTAMP   NULL,
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_shift_breaks       PRIMARY KEY (break_id),
    CONSTRAINT fk_shift_breaks_shift FOREIGN KEY (shift_id) REFERENCES staff_shifts(shift_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_shift_breaks_type CHECK (break_type IN ('tea','lunch')),
    INDEX idx_shift_breaks_shift (shift_id, ended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    expires_at         DATETIME    NOT NULL,
    created_by         VARCHAR(36) NULL,
    created_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at        DATETIME    NULL,
    updated_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_booking_holds           PRIMARY KEY (hold_id),
    CONSTRAINT fk_booking_holds_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_customer  FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_service   FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_booking_holds_staff     FOREIGN KEY (staff_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_booking_holds_status   CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_booking_holds_duration CHECK (duration_minutes > 0),
    INDEX idx_booking_holds_staff_slot (tenant_id, staff_id, scheduled_date, status, expires_at),
    INDEX idx_booking_holds_expiry (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    deposit_paid        TINYINT(1)    NOT NULL DEFAULT 0,
    notes               TEXT          NULL,
    booking_source      VARCHAR(20)   NOT NULL DEFAULT 'online',
    booking_hold_id     VARCHAR(36)   NULL,
    internal_notes      TEXT          NULL,
    cancellation_reason TEXT          NULL,
    cancelled_by        VARCHAR(36)   NULL,
    cancelled_at        TIMESTAMP     NULL,
    completed_at        TIMESTAMP     NULL,
    reminder_sent       TINYINT(1)    NOT NULL DEFAULT 0,
    created_by          VARCHAR(36)   NULL,
    created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_appointments          PRIMARY KEY (appointment_id),
    CONSTRAINT fk_appointments_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_service  FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_staff    FOREIGN KEY (staff_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_appointments_hold     FOREIGN KEY (booking_hold_id) REFERENCES booking_holds(hold_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_appointments_status  CHECK (status IN ('scheduled','confirmed','in_progress','completed','cancelled','no_show')),
    INDEX idx_appointments_tenant (tenant_id),
    INDEX idx_appointments_branch (branch_id),
    INDEX idx_appointments_customer (tenant_customer_id),
    INDEX idx_appointments_staff (staff_id),
    INDEX idx_appointments_date (branch_id, scheduled_date),
    INDEX idx_appointments_status (tenant_id, status),
    INDEX idx_appointments_tenant_date (tenant_id, scheduled_date),
    INDEX idx_appointments_hold (booking_hold_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appointment_status_history (
    history_id      VARCHAR(36) NOT NULL,
    appointment_id  VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    reason          TEXT        NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_appointment_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_ash_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(appointment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_ash_appointment (appointment_id),
    INDEX idx_ash_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Inventory / orders
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_categories (
    category_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    name          VARCHAR(150) NOT NULL,
    description   TEXT         NULL,
    display_order INT          NOT NULL DEFAULT 0,
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_product_categories        PRIMARY KEY (category_id),
    CONSTRAINT fk_product_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_product_categories_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
    product_id    VARCHAR(36)   NOT NULL,
    tenant_id     VARCHAR(36)   NOT NULL,
    category_id   VARCHAR(36)   NULL,
    name          VARCHAR(150)  NOT NULL,
    sku           VARCHAR(100)  NULL,
    description   TEXT          NULL,
    unit_price    DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    is_serialized TINYINT(1)    NOT NULL DEFAULT 0,
    is_active     TINYINT(1)    NOT NULL DEFAULT 1,
    created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_products          PRIMARY KEY (product_id),
    CONSTRAINT fk_products_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES product_categories(category_id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_products_tenant (tenant_id),
    INDEX idx_products_sku (tenant_id, sku),
    INDEX idx_products_active (tenant_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory (
    inventory_id        VARCHAR(36) NOT NULL,
    tenant_id           VARCHAR(36) NOT NULL,
    product_id          VARCHAR(36) NOT NULL,
    quantity            INT         NOT NULL DEFAULT 0,
    low_stock_threshold INT         NOT NULL DEFAULT 5,
    updated_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_inventory         PRIMARY KEY (inventory_id),
    CONSTRAINT uq_inventory_product UNIQUE KEY (tenant_id, product_id),
    CONSTRAINT fk_inventory_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_inventory_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_inventory_qty    CHECK (quantity >= 0),
    INDEX idx_inventory_tenant (tenant_id),
    INDEX idx_inventory_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_stock_movements         PRIMARY KEY (movement_id),
    CONSTRAINT fk_stock_movements_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_movements_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_stock_movement_type    CHECK (movement_type IN ('purchase','sale','adjustment','transfer_in','transfer_out','return','write_off')),
    INDEX idx_stock_movements_tenant (tenant_id),
    INDEX idx_stock_movements_product (product_id),
    INDEX idx_stock_movements_branch (branch_id),
    INDEX idx_stock_movements_created (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfers (
    transfer_id    VARCHAR(36) NOT NULL,
    tenant_id      VARCHAR(36) NOT NULL,
    from_branch_id VARCHAR(36) NULL,
    to_branch_id   VARCHAR(36) NOT NULL,
    status         VARCHAR(30) NOT NULL DEFAULT 'draft',
    notes          TEXT        NULL,
    dispatched_at  TIMESTAMP   NULL,
    dispatched_by  VARCHAR(36) NULL,
    received_at    TIMESTAMP   NULL,
    received_by    VARCHAR(36) NULL,
    created_by     VARCHAR(36) NULL,
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_stock_transfers        PRIMARY KEY (transfer_id),
    CONSTRAINT fk_stock_transfers_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_from   FOREIGN KEY (from_branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfers_to     FOREIGN KEY (to_branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_stock_transfer_status CHECK (status IN ('draft','dispatched','partially_received','received','discrepancy_flagged','closed')),
    INDEX idx_stock_transfers_tenant (tenant_id),
    INDEX idx_stock_transfers_from (from_branch_id),
    INDEX idx_stock_transfers_to (to_branch_id),
    INDEX idx_stock_transfers_status (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    item_id           VARCHAR(36) NOT NULL,
    transfer_id       VARCHAR(36) NOT NULL,
    product_id        VARCHAR(36) NOT NULL,
    quantity_sent     INT         NOT NULL,
    quantity_received INT         NULL,
    notes             TEXT        NULL,
    CONSTRAINT pk_stock_transfer_items          PRIMARY KEY (item_id),
    CONSTRAINT fk_stock_transfer_items_transfer FOREIGN KEY (transfer_id) REFERENCES stock_transfers(transfer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_stock_transfer_items_product  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_stock_transfer_items_transfer (transfer_id),
    INDEX idx_stock_transfer_items_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    dispatched_at         TIMESTAMP     NULL,
    dispatched_by         VARCHAR(36)   NULL,
    assigned_dispatch_id  VARCHAR(36)   NULL,
    released_at           TIMESTAMP     NULL,
    pickup_verified_at    TIMESTAMP     NULL,
    courier_name          VARCHAR(150)  NULL,
    courier_notes         TEXT          NULL,
    completed_at          TIMESTAMP     NULL,
    cancelled_at          TIMESTAMP     NULL,
    cancellation_reason   TEXT          NULL,
    created_by            VARCHAR(36)   NULL,
    created_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_orders            PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_customer   FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_orders_dispatch   FOREIGN KEY (assigned_dispatch_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_orders_status    CHECK (status IN (
      'pending_payment','confirmed','preparing','ready_for_pickup',
      'out_for_delivery','in_transit','completed','cancelled','refunded','returned'
    )),
    CONSTRAINT chk_orders_type      CHECK (order_type IN ('retail','delivery')),
    INDEX idx_orders_tenant (tenant_id),
    INDEX idx_orders_branch (branch_id),
    INDEX idx_orders_customer (tenant_customer_id),
    INDEX idx_orders_status (tenant_id, status),
    INDEX idx_orders_created (tenant_id, created_at),
    INDEX idx_orders_dispatch (assigned_dispatch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
    item_id     VARCHAR(36)   NOT NULL,
    order_id    VARCHAR(36)   NOT NULL,
    product_id  VARCHAR(36)   NOT NULL,
    quantity    INT           NOT NULL,
    unit_price  DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_order_items         PRIMARY KEY (item_id),
    CONSTRAINT fk_order_items_order   FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_order_items_qty    CHECK (quantity > 0),
    INDEX idx_order_items_order (order_id),
    INDEX idx_order_items_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
    history_id      VARCHAR(36) NOT NULL,
    order_id        VARCHAR(36) NOT NULL,
    previous_status VARCHAR(30) NULL,
    new_status      VARCHAR(30) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_order_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_osh_order (order_id),
    INDEX idx_osh_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    is_default           TINYINT(1)   NOT NULL DEFAULT 0,
    is_active            TINYINT(1)   NOT NULL DEFAULT 1,
    verification_status  VARCHAR(20)  NOT NULL DEFAULT 'unverified',
    created_by           VARCHAR(36)  NULL,
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_accounts           PRIMARY KEY (account_id),
    CONSTRAINT fk_payment_accounts_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_accounts_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payment_accounts_provider CHECK (provider IN ('mpesa','kcb','equity','im_bank','cash')),
    INDEX idx_payment_accounts_tenant (tenant_id),
    INDEX idx_payment_accounts_active (tenant_id, is_active),
    INDEX idx_payment_accounts_branch (tenant_id, branch_id),
    INDEX idx_payment_accounts_default (tenant_id, is_default)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    gateway_response   JSON          NULL,
    confirmed_at       TIMESTAMP     NULL,
    confirmed_by       VARCHAR(36)   NULL,
    refunded_at        TIMESTAMP     NULL,
    refund_reason      TEXT          NULL,
    notes              TEXT          NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payments           PRIMARY KEY (payment_id),
    CONSTRAINT fk_payments_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_branch    FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_payments_account   FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payments_method   CHECK (payment_method IN ('mpesa','kcb','equity','im_bank','cash')),
    CONSTRAINT chk_payments_purpose  CHECK (payment_purpose IN ('full','deposit','balance')),
    CONSTRAINT chk_payments_status   CHECK (status IN ('pending','confirmed','refunded','partial_refund','failed')),
    CONSTRAINT chk_payments_ref_type CHECK (reference_type IN ('appointment','order','package_inquiry','booking_hold')),
    INDEX idx_payments_tenant (tenant_id),
    INDEX idx_payments_reference (reference_type, reference_id),
    INDEX idx_payments_customer (tenant_customer_id),
    INDEX idx_payments_status (tenant_id, status),
    INDEX idx_payments_gateway_ref (gateway_ref),
    INDEX idx_payments_created (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_provider_configs (
    provider_config_id VARCHAR(36) NOT NULL,
    provider ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,
    environment ENUM('sandbox','production') NOT NULL DEFAULT 'sandbox',
    status ENUM('active','inactive') NOT NULL DEFAULT 'inactive',
    credentials_ref TEXT NULL,
    webhook_secret_ref TEXT NULL,
    callback_path VARCHAR(255) NOT NULL,
    last_test_status ENUM('never','success','failed','not_supported') NOT NULL DEFAULT 'never',
    last_tested_at DATETIME NULL,
    last_test_message VARCHAR(500) NULL,
    created_by VARCHAR(36) NULL,
    updated_by VARCHAR(36) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_provider_configs PRIMARY KEY (provider_config_id),
    UNIQUE KEY uq_payment_provider_environment (provider, environment),
    INDEX idx_payment_provider_status (provider, status),
    INDEX idx_payment_provider_tested (last_test_status, last_tested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_attempts (
    attempt_id          VARCHAR(36)  NOT NULL,
    payment_id          VARCHAR(36)  NOT NULL,
    tenant_id           VARCHAR(36)  NOT NULL,
    account_id          VARCHAR(36)  NOT NULL,
    provider            ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,
    merchant_request_id VARCHAR(150) NULL,
    checkout_request_id VARCHAR(150) NULL,
    provider_request_id VARCHAR(150) NULL,
    payer_phone         VARCHAR(20)  NULL,
    status              ENUM('pending','confirmed','failed','cancelled') NOT NULL DEFAULT 'pending',
    result_code         VARCHAR(50)  NULL,
    result_description  VARCHAR(500) NULL,
    response_payload    JSON         NULL,
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_attempts          PRIMARY KEY (attempt_id),
    CONSTRAINT fk_payment_attempts_payment  FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_attempts_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_attempts_account  FOREIGN KEY (account_id) REFERENCES payment_accounts(account_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    UNIQUE KEY uq_payment_attempt_checkout (provider, checkout_request_id),
    INDEX idx_payment_attempt_payment (payment_id),
    INDEX idx_payment_attempt_tenant (tenant_id, provider, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    resolved_at    DATETIME    NULL,
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_exceptions         PRIMARY KEY (exception_id),
    CONSTRAINT fk_payment_exceptions_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payment_exceptions_hold    FOREIGN KEY (hold_id) REFERENCES booking_holds(hold_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_payment_exceptions_reason CHECK (reason IN ('slot_taken','hold_cancelled','hold_unusable')),
    CONSTRAINT chk_payment_exceptions_status CHECK (status IN ('open','resolved','refunded')),
    CONSTRAINT uq_payment_exceptions_payment UNIQUE (payment_id),
    INDEX idx_payment_exceptions_tenant (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_payer_contacts (
    payer_contact_id VARCHAR(36) NOT NULL,
    tenant_id        VARCHAR(36) NOT NULL,
    payment_id       VARCHAR(36) NOT NULL,
    phone            VARCHAR(20) NOT NULL,
    source           VARCHAR(20) NOT NULL DEFAULT 'stk',
    created_at       TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_payment_payer_contacts PRIMARY KEY (payer_contact_id),
    CONSTRAINT fk_ppc_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ppc_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ppc_source CHECK (source IN ('stk','manual','webhook')),
    CONSTRAINT uq_ppc_payment UNIQUE (payment_id),
    INDEX idx_ppc_tenant (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    is_active        TINYINT(1)    NOT NULL DEFAULT 1,
    created_by       VARCHAR(36)   NULL,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_pricing_rules         PRIMARY KEY (rule_id),
    CONSTRAINT fk_pricing_rules_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pricing_rules_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_pricing_rules_branch  FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_pricing_rule_type    CHECK (rule_type IN ('peak_hour','off_peak','weekend','holiday','seasonal','branch_override','staff_override')),
    CONSTRAINT chk_pricing_adj_type     CHECK (adjustment_type IN ('fixed','percentage','replace')),
    INDEX idx_pricing_rules_tenant (tenant_id),
    INDEX idx_pricing_rules_service (tenant_id, service_id),
    INDEX idx_pricing_rules_branch (tenant_id, branch_id),
    INDEX idx_pricing_rules_active (tenant_id, is_active, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    valid_from         DATETIME      NOT NULL,
    valid_to           DATETIME      NOT NULL,
    is_active          TINYINT(1)    NOT NULL DEFAULT 1,
    created_by         VARCHAR(36)   NULL,
    created_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_promotions            PRIMARY KEY (promotion_id),
    CONSTRAINT uq_promotions_code       UNIQUE KEY (tenant_id, promo_code),
    CONSTRAINT fk_promotions_tenant     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotions_branch     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_promotions_customer   FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_promotions_disc_type CHECK (discount_type IN ('percentage','fixed','free_service')),
    CONSTRAINT chk_promotions_applies   CHECK (applies_to IN ('all','services','products','appointments','orders')),
    INDEX idx_promotions_tenant (tenant_id),
    INDEX idx_promotions_code (tenant_id, promo_code),
    INDEX idx_promotions_active (tenant_id, is_active, valid_from, valid_to),
    INDEX idx_promotions_customer (tenant_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotion_service_rules (
    rule_id      VARCHAR(36) NOT NULL,
    promotion_id VARCHAR(36) NOT NULL,
    service_id   VARCHAR(36) NOT NULL,
    CONSTRAINT pk_promotion_service_rules      PRIMARY KEY (rule_id),
    CONSTRAINT uq_promotion_service_rules_pair UNIQUE KEY (promotion_id, service_id),
    CONSTRAINT fk_psr_promotion FOREIGN KEY (promotion_id) REFERENCES promotions(promotion_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_psr_service   FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_psr_promotion (promotion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotion_usage (
    usage_id           VARCHAR(36)   NOT NULL,
    promotion_id       VARCHAR(36)   NOT NULL,
    tenant_id          VARCHAR(36)   NOT NULL,
    tenant_customer_id VARCHAR(36)   NOT NULL,
    reference_type     VARCHAR(20)   NOT NULL,
    reference_id       VARCHAR(36)   NOT NULL,
    discount_applied   DECIMAL(10,2) NOT NULL,
    used_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_promotion_usage           PRIMARY KEY (usage_id),
    CONSTRAINT fk_promotion_usage_promotion FOREIGN KEY (promotion_id) REFERENCES promotions(promotion_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_promotion_usage_customer  FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_promotion_usage_promotion (promotion_id),
    INDEX idx_promotion_usage_customer (tenant_customer_id),
    INDEX idx_promotion_usage_reference (reference_type, reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    deposit_paid        TINYINT(1)    NOT NULL DEFAULT 0,
    final_price         DECIMAL(10,2) NULL,
    scheduled_date      DATE          NULL,
    scheduled_time      TIME          NULL,
    notes               TEXT          NULL,
    internal_notes      TEXT          NULL,
    assigned_to         VARCHAR(36)   NULL,
    expires_at          TIMESTAMP     NULL,
    confirmed_at        TIMESTAMP     NULL,
    completed_at        TIMESTAMP     NULL,
    cancelled_at        TIMESTAMP     NULL,
    cancellation_reason TEXT          NULL,
    created_by          VARCHAR(36)   NULL,
    created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_package_inquiries          PRIMARY KEY (inquiry_id),
    CONSTRAINT fk_package_inquiries_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_branch   FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_package_inquiries_assigned FOREIGN KEY (assigned_to) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_package_inquiry_status    CHECK (status IN ('pending','quoted','accepted','deposit_paid','confirmed','completed','cancelled')),
    INDEX idx_package_inquiries_tenant (tenant_id),
    INDEX idx_package_inquiries_customer (tenant_customer_id),
    INDEX idx_package_inquiries_status (tenant_id, status),
    INDEX idx_package_inquiries_assigned (assigned_to),
    INDEX idx_package_inquiries_branch (branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS package_inquiry_services (
    item_id    VARCHAR(36)   NOT NULL,
    inquiry_id VARCHAR(36)   NOT NULL,
    service_id VARCHAR(36)   NOT NULL,
    quantity   INT           NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NULL,
    notes      TEXT          NULL,
    CONSTRAINT pk_package_inquiry_services PRIMARY KEY (item_id),
    CONSTRAINT fk_pis_inquiry FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_pis_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_pis_inquiry (inquiry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS package_inquiry_status_history (
    history_id      VARCHAR(36) NOT NULL,
    inquiry_id      VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_by      VARCHAR(36) NULL,
    notes           TEXT        NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_package_inquiry_status_history PRIMARY KEY (history_id),
    CONSTRAINT fk_pish_inquiry FOREIGN KEY (inquiry_id) REFERENCES package_inquiries(inquiry_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_pish_inquiry (inquiry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_action_tokens (
    token_id           VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    tenant_customer_id VARCHAR(36)  NOT NULL,
    token_hash         VARCHAR(255) NOT NULL,
    action_type        VARCHAR(30)  NOT NULL,
    reference_type     VARCHAR(30)  NOT NULL,
    reference_id       VARCHAR(36)  NOT NULL,
    expires_at         TIMESTAMP    NOT NULL,
    used_at            TIMESTAMP    NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_action_tokens      PRIMARY KEY (token_id),
    CONSTRAINT uq_customer_action_tokens_hash UNIQUE KEY (token_hash),
    CONSTRAINT fk_cat_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_cat_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_cat_action_type    CHECK (action_type IN ('booking_view','order_view','package_view','service_rating','product_rating','product_verify')),
    CONSTRAINT chk_cat_reference_type CHECK (reference_type IN ('appointment','order','package_inquiry','service','product')),
    INDEX idx_cat_tenant (tenant_id),
    INDEX idx_cat_customer (tenant_customer_id),
    INDEX idx_cat_reference (reference_type, reference_id),
    INDEX idx_cat_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ratings (
    rating_id               VARCHAR(36) NOT NULL,
    tenant_id               VARCHAR(36) NOT NULL,
    tenant_customer_id      VARCHAR(36) NOT NULL,
    rating_type             VARCHAR(20) NOT NULL,
    reference_id            VARCHAR(36) NOT NULL,
    score                   TINYINT     NOT NULL,
    comment                 TEXT        NULL,
    owner_response          TEXT        NULL,
    owner_responded_at      TIMESTAMP   NULL,
    published_as_testimonial TINYINT(1) NOT NULL DEFAULT 0,
    is_verified             TINYINT(1)  NOT NULL DEFAULT 0,
    token_id                VARCHAR(36) NULL,
    created_at              TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ratings          PRIMARY KEY (rating_id),
    CONSTRAINT fk_ratings_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ratings_customer FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_ratings_score   CHECK (score BETWEEN 1 AND 5),
    CONSTRAINT chk_ratings_type    CHECK (rating_type IN ('service','product')),
    INDEX idx_ratings_tenant (tenant_id),
    INDEX idx_ratings_reference (rating_type, reference_id),
    INDEX idx_ratings_customer (tenant_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_snapshots (
    snapshot_id  VARCHAR(36) NOT NULL,
    tenant_id    VARCHAR(36) NOT NULL,
    report_type  VARCHAR(50) NOT NULL,
    period_from  DATE        NOT NULL,
    period_to    DATE        NOT NULL,
    branch_id    VARCHAR(36) NULL,
    granularity  VARCHAR(20) NOT NULL DEFAULT 'daily',
    data         JSON        NOT NULL,
    generated_by VARCHAR(36) NULL,
    generated_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_report_snapshots        PRIMARY KEY (snapshot_id),
    CONSTRAINT fk_report_snapshots_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_report_snapshots_gran  CHECK (granularity IN ('hourly','daily','weekly','monthly')),
    INDEX idx_report_snapshots_tenant (tenant_id),
    INDEX idx_report_snapshots_type (tenant_id, report_type, period_from, period_to),
    INDEX idx_report_snapshots_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    payload         JSON         NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'pending',
    sent_at         TIMESTAMP    NULL,
    failure_reason  TEXT         NULL,
    retry_count     INT          NOT NULL DEFAULT 0,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notifications            PRIMARY KEY (notification_id),
    CONSTRAINT chk_notifications_channel   CHECK (channel IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notifications_status    CHECK (status IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notifications_recipient CHECK (recipient_type IN ('customer','user')),
    INDEX idx_notifications_tenant (tenant_id),
    INDEX idx_notifications_recipient (recipient_type, recipient_id),
    INDEX idx_notifications_status (status),
    INDEX idx_notifications_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_templates (
    template_id  VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NULL,
    template_key VARCHAR(100) NOT NULL,
    channel      VARCHAR(20)  NOT NULL,
    language     VARCHAR(10)  NOT NULL DEFAULT 'en',
    subject      VARCHAR(255) NULL,
    body         TEXT         NOT NULL,
    variables    JSON         NULL,
    is_active    TINYINT(1)   NOT NULL DEFAULT 1,
    is_system    TINYINT(1)   NOT NULL DEFAULT 0,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_notification_templates         PRIMARY KEY (template_id),
    CONSTRAINT uq_notification_templates_key     UNIQUE KEY (tenant_id, template_key, channel, language),
    CONSTRAINT fk_notification_templates_tenant  FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_template_channel CHECK (channel IN ('sms','email','push','whatsapp')),
    INDEX idx_notification_templates_tenant (tenant_id),
    INDEX idx_notification_templates_key (template_key, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_schedules (
    schedule_id       VARCHAR(36) NOT NULL,
    tenant_id         VARCHAR(36) NOT NULL,
    reference_type    VARCHAR(30) NOT NULL,
    reference_id      VARCHAR(36) NOT NULL,
    notification_type VARCHAR(50) NOT NULL,
    channel           VARCHAR(20) NOT NULL,
    recipient_type    VARCHAR(20) NOT NULL,
    recipient_id      VARCHAR(36) NOT NULL,
    scheduled_at      TIMESTAMP   NOT NULL,
    status            VARCHAR(20) NOT NULL DEFAULT 'pending',
    notification_id   VARCHAR(36) NULL,
    created_at        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notification_schedules           PRIMARY KEY (schedule_id),
    CONSTRAINT fk_notification_schedules_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_notification_schedule_channel   CHECK (channel IN ('sms','email','push','whatsapp')),
    CONSTRAINT chk_notification_schedule_status    CHECK (status IN ('pending','sent','failed','cancelled')),
    CONSTRAINT chk_notification_schedule_recipient CHECK (recipient_type IN ('customer','user')),
    INDEX idx_notification_schedules_tenant (tenant_id),
    INDEX idx_notification_schedules_reference (reference_type, reference_id),
    INDEX idx_notification_schedules_scheduled (status, scheduled_at),
    INDEX idx_notification_schedules_type (tenant_id, notification_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inbox_messages (
    message_id        VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NULL,
    sender_id         VARCHAR(36)  NULL,
    audience          VARCHAR(20)  NOT NULL DEFAULT 'user',
    recipient_user_id VARCHAR(36)  NULL,
    title             VARCHAR(200) NOT NULL,
    body              TEXT         NOT NULL,
    link              VARCHAR(500) NULL,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inbox_messages  PRIMARY KEY (message_id),
    CONSTRAINT chk_inbox_audience CHECK (audience IN ('user','tenant','platform')),
    CONSTRAINT fk_inbox_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_sender    FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_recipient FOREIGN KEY (recipient_user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_inbox_recipient (recipient_user_id, created_at),
    INDEX idx_inbox_tenant (tenant_id, created_at),
    INDEX idx_inbox_audience (audience, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inbox_reads (
    message_id VARCHAR(36) NOT NULL,
    user_id    VARCHAR(36) NOT NULL,
    read_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inbox_reads         PRIMARY KEY (message_id, user_id),
    CONSTRAINT fk_inbox_reads_message FOREIGN KEY (message_id) REFERENCES inbox_messages(message_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_inbox_reads_user    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Conversations / AI
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customer_contact_methods (
    contact_method_id  VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    tenant_customer_id VARCHAR(36)  NOT NULL,
    method_type        VARCHAR(20)  NOT NULL,
    value              VARCHAR(255) NOT NULL,
    is_primary         TINYINT(1)   NOT NULL DEFAULT 0,
    purpose            VARCHAR(20)  NOT NULL DEFAULT 'notification',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_contact_methods  PRIMARY KEY (contact_method_id),
    CONSTRAINT fk_ccm_tenant                FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccm_customer              FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ccm_method_type          CHECK (method_type IN ('whatsapp','phone','email')),
    CONSTRAINT chk_ccm_purpose              CHECK (purpose IN ('conversation','booking','notification','payment')),
    CONSTRAINT uq_ccm_customer_method_value UNIQUE (tenant_id, tenant_customer_id, method_type, value),
    INDEX idx_ccm_tenant_customer (tenant_id, tenant_customer_id),
    INDEX idx_ccm_lookup (tenant_id, method_type, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    last_message_at    DATETIME     NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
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
    )),
    INDEX idx_cc_tenant_status (tenant_id, status, last_message_at),
    INDEX idx_cc_channel_lookup (tenant_id, channel, channel_identifier),
    INDEX idx_cc_customer (tenant_id, tenant_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_reservations (
    reservation_id     VARCHAR(36) NOT NULL,
    tenant_id          VARCHAR(36) NOT NULL,
    product_id         VARCHAR(36) NOT NULL,
    branch_id          VARCHAR(36) NULL,
    tenant_customer_id VARCHAR(36) NULL,
    conversation_id    VARCHAR(36) NULL,
    quantity           INT         NOT NULL DEFAULT 1,
    status             VARCHAR(20) NOT NULL DEFAULT 'active',
    expires_at         DATETIME    NOT NULL,
    created_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_product_reservations PRIMARY KEY (reservation_id),
    CONSTRAINT fk_pres_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_product      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pres_branch       FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_customer     FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_pres_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_pres_status      CHECK (status IN ('active','converted','expired','released','cancelled')),
    CONSTRAINT chk_pres_qty         CHECK (quantity > 0),
    INDEX idx_pres_tenant_product (tenant_id, product_id, status, expires_at),
    INDEX idx_pres_expiry (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_conversation_messages (
    message_id          VARCHAR(36) NOT NULL,
    conversation_id     VARCHAR(36) NOT NULL,
    tenant_id           VARCHAR(36) NOT NULL,
    sender_type         VARCHAR(20) NOT NULL,
    sender_user_id      VARCHAR(36) NULL,
    body                TEXT        NOT NULL,
    provider_message_id VARCHAR(80) NULL,
    metadata_json       TEXT        NULL,
    created_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customer_conversation_messages PRIMARY KEY (message_id),
    CONSTRAINT fk_ccmsg_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_sender_user  FOREIGN KEY (sender_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ccmsg_sender_type CHECK (sender_type IN ('customer','staff','system')),
    CONSTRAINT uq_ccmsg_provider_message UNIQUE (provider_message_id),
    INDEX idx_ccm_thread (conversation_id, created_at),
    INDEX idx_ccm_tenant (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS website_chat_sessions (
    session_id      VARCHAR(36) NOT NULL,
    tenant_id       VARCHAR(36) NOT NULL,
    conversation_id VARCHAR(36) NOT NULL,
    token_hash      CHAR(64)    NOT NULL,
    expires_at      DATETIME    NOT NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_website_chat_sessions PRIMARY KEY (session_id),
    CONSTRAINT fk_wcs_tenant       FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_wcs_conversation FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_wcs_token_hash   UNIQUE (token_hash),
    INDEX idx_wcs_tenant_expiry (tenant_id, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_agents (
    agent_id   VARCHAR(36)  NOT NULL,
    tenant_id  VARCHAR(36)  NULL,
    name       VARCHAR(120) NOT NULL,
    status     VARCHAR(20)  NOT NULL DEFAULT 'active',
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_agents        PRIMARY KEY (agent_id),
    CONSTRAINT fk_ai_agents_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ai_agents_status CHECK (status IN ('active','disabled')),
    INDEX idx_ai_agents_tenant (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_agent_versions (
    version_id    VARCHAR(36) NOT NULL,
    agent_id      VARCHAR(36) NOT NULL,
    version       INT         NOT NULL,
    model         VARCHAR(80) NOT NULL DEFAULT 'gpt-4o-mini',
    system_prompt TEXT        NOT NULL,
    is_active     TINYINT(1)  NOT NULL DEFAULT 0,
    created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_agent_versions       PRIMARY KEY (version_id),
    CONSTRAINT fk_ai_agent_versions_agent FOREIGN KEY (agent_id) REFERENCES ai_agents(agent_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_agent_versions       UNIQUE (agent_id, version),
    INDEX idx_ai_agent_versions_active (agent_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tool_calls        PRIMARY KEY (tool_call_id),
    CONSTRAINT fk_ai_tool_calls_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_tool_calls_thread FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_tool_calls_status CHECK (status IN ('ok','error','denied')),
    INDEX idx_ai_tool_calls_tenant (tenant_id, created_at),
    INDEX idx_ai_tool_calls_thread (conversation_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_knowledge_documents (
    document_id VARCHAR(36)  NOT NULL,
    tenant_id   VARCHAR(36)  NULL,
    title       VARCHAR(200) NOT NULL,
    body        TEXT         NOT NULL,
    is_public   TINYINT(1)   NOT NULL DEFAULT 1,
    is_approved TINYINT(1)   NOT NULL DEFAULT 0,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_knowledge_documents PRIMARY KEY (document_id),
    CONSTRAINT fk_ai_knowledge_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_ai_knowledge_public (tenant_id, is_public, is_approved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_tool_permissions (
    permission_id VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NOT NULL,
    tool_name     VARCHAR(100) NOT NULL,
    enabled       TINYINT(1)   NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tool_permissions PRIMARY KEY (permission_id),
    CONSTRAINT fk_ai_tool_perm_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_tool_permission  UNIQUE (tenant_id, tool_name),
    INDEX idx_ai_tool_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_handoffs (
    handoff_id       VARCHAR(36)  NOT NULL,
    conversation_id  VARCHAR(36)  NOT NULL,
    tenant_id        VARCHAR(36)  NOT NULL,
    reason           VARCHAR(255) NOT NULL,
    assigned_user_id VARCHAR(36)  NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'pending',
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at      DATETIME     NULL,
    CONSTRAINT pk_ai_handoffs        PRIMARY KEY (handoff_id),
    CONSTRAINT fk_ai_handoffs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_thread FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_user   FOREIGN KEY (assigned_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_handoffs_status CHECK (status IN ('pending','assigned','active','resolved')),
    INDEX idx_handoff_tenant (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_tenant_config (
    tenant_id          VARCHAR(36)  NOT NULL,
    ai_enabled         TINYINT(1)   NOT NULL DEFAULT 1,
    greeting           VARCHAR(500) NULL,
    tone               VARCHAR(40)  NULL,
    public_description TEXT         NULL,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_ai_tenant_config        PRIMARY KEY (tenant_id),
    CONSTRAINT fk_ai_tenant_config_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------------
-- Seed rows that previous migrations inserted
-- ---------------------------------------------------------------------------

INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
SELECT
  UUID(), NULL, 'auth.welcome', 'email', 'en',
  'Your SPA Platform account',
  '<p>Hello {{recipient_name}},</p><p>Your SPA Platform account has been created.</p><p><strong>Email:</strong> {{email}}<br><strong>Temporary password:</strong> {{temporary_password}}<br><strong>Role:</strong> {{role}}</p><p>For security, you must change this password the first time you sign in.</p><p>Please sign in using the management portal.</p>',
  JSON_ARRAY('recipient_name','email','temporary_password','role'), 1
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates
  WHERE tenant_id IS NULL AND template_key = 'auth.welcome' AND channel = 'email' AND language = 'en'
);

INSERT INTO notification_templates
  (template_id, tenant_id, template_key, channel, language, subject, body, variables, is_system)
SELECT
  UUID(), NULL, 'auth.password_reset', 'email', 'en',
  'Reset your SPA Platform password',
  '<p>Hello {{recipient_name}},</p><p>A password reset was requested for your SPA Platform account. Use the link below to choose a new password:</p><p><a href="{{reset_url}}">Reset my password</a></p><p>This link expires in {{expires_minutes}} minutes and can only be used once. If you did not request this, no action is needed — your current password remains active.</p>',
  JSON_ARRAY('recipient_name','reset_url','expires_minutes'), 1
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates
  WHERE tenant_id IS NULL AND template_key = 'auth.password_reset' AND channel = 'email' AND language = 'en'
);

INSERT INTO ai_agents (agent_id, tenant_id, name, status)
VALUES ('a1000000-0000-4000-8000-000000000001', NULL, 'Public salon assistant', 'active')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO ai_agent_versions (version_id, agent_id, version, model, system_prompt, is_active)
VALUES (
  'a1000000-0000-4000-8000-000000000002',
  'a1000000-0000-4000-8000-000000000001',
  1,
  'qwen3:8b',
  'You are the inbuilt salon assistant for one tenant of the SPA platform. You never choose the tenant. The server already resolved it. You never query or write the database. You never confirm a payment or a booking. Payment callbacks and MySQL are the source of truth. A booking hold is temporary and is not a confirmed appointment. You only use approved tools. If you lack confidence, ask one clarifying question or request a human handoff. You never expose secrets, other tenants, or private financial configuration.',
  1
)
ON DUPLICATE KEY UPDATE
  model = VALUES(model),
  system_prompt = VALUES(system_prompt),
  is_active = VALUES(is_active);
