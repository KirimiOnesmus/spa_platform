-- Phase C: customer communication — contact methods, shared conversations,
-- website chat sessions, and payer contacts separate from identity.

CREATE TABLE IF NOT EXISTS customer_contact_methods (
    contact_method_id    VARCHAR(36)  NOT NULL,
    tenant_id            VARCHAR(36)  NOT NULL,
    tenant_customer_id   VARCHAR(36)  NOT NULL,
    method_type          VARCHAR(20)  NOT NULL,
    value                VARCHAR(255) NOT NULL,
    is_primary           TINYINT(1)   NOT NULL DEFAULT 0,
    purpose              VARCHAR(20)  NOT NULL DEFAULT 'notification',
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_customer_contact_methods          PRIMARY KEY (contact_method_id),
    CONSTRAINT fk_ccm_tenant                        FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccm_customer                      FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ccm_method_type                  CHECK (method_type IN ('whatsapp','phone','email')),
    CONSTRAINT chk_ccm_purpose                      CHECK (purpose IN ('conversation','booking','notification','payment')),
    CONSTRAINT uq_ccm_customer_method_value         UNIQUE (tenant_id, tenant_customer_id, method_type, value),

    INDEX idx_ccm_tenant_customer (tenant_id, tenant_customer_id),
    INDEX idx_ccm_lookup          (tenant_id, method_type, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_payer_contacts (
    payer_contact_id  VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NOT NULL,
    payment_id        VARCHAR(36)  NOT NULL,
    phone             VARCHAR(20)  NOT NULL,
    source            VARCHAR(20)  NOT NULL DEFAULT 'stk',
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_payment_payer_contacts        PRIMARY KEY (payer_contact_id),
    CONSTRAINT fk_ppc_tenant                    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ppc_payment                   FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ppc_source                   CHECK (source IN ('stk','manual','webhook')),
    CONSTRAINT uq_ppc_payment                   UNIQUE (payment_id),

    INDEX idx_ppc_tenant (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_conversations (
    conversation_id      VARCHAR(36)  NOT NULL,
    tenant_id            VARCHAR(36)  NOT NULL,
    branch_id            VARCHAR(36)  NULL,
    tenant_customer_id   VARCHAR(36)  NULL,
    channel              VARCHAR(20)  NOT NULL,
    channel_identifier   VARCHAR(80)  NOT NULL,
    display_name         VARCHAR(150) NULL,
    mode                 VARCHAR(20)  NOT NULL DEFAULT 'AI_ACTIVE',
    status               VARCHAR(20)  NOT NULL DEFAULT 'open',
    last_message_at      DATETIME     NULL,
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_customer_conversations        PRIMARY KEY (conversation_id),
    CONSTRAINT fk_cc_tenant                     FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_cc_branch                     FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_cc_customer                   FOREIGN KEY (tenant_customer_id) REFERENCES tenant_customers(tenant_customer_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_cc_channel                   CHECK (channel IN ('whatsapp','website')),
    CONSTRAINT chk_cc_mode                      CHECK (mode IN ('AI_ACTIVE','HUMAN_ACTIVE')),
    CONSTRAINT chk_cc_status                    CHECK (status IN ('open','handoff_requested','closed')),

    INDEX idx_cc_tenant_status   (tenant_id, status, last_message_at),
    INDEX idx_cc_channel_lookup  (tenant_id, channel, channel_identifier),
    INDEX idx_cc_customer        (tenant_id, tenant_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_conversation_messages (
    message_id            VARCHAR(36)  NOT NULL,
    conversation_id       VARCHAR(36)  NOT NULL,
    tenant_id             VARCHAR(36)  NOT NULL,
    sender_type           VARCHAR(20)  NOT NULL,
    sender_user_id        VARCHAR(36)  NULL,
    body                  TEXT         NOT NULL,
    provider_message_id   VARCHAR(80)  NULL,
    metadata_json         TEXT         NULL,
    created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_customer_conversation_messages PRIMARY KEY (message_id),
    CONSTRAINT fk_ccmsg_conversation             FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_tenant                   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ccmsg_sender_user              FOREIGN KEY (sender_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ccmsg_sender_type             CHECK (sender_type IN ('customer','staff','system')),
    CONSTRAINT uq_ccmsg_provider_message         UNIQUE (provider_message_id),

    INDEX idx_ccm_thread (conversation_id, created_at),
    INDEX idx_ccm_tenant (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS website_chat_sessions (
    session_id        VARCHAR(36)  NOT NULL,
    tenant_id         VARCHAR(36)  NOT NULL,
    conversation_id   VARCHAR(36)  NOT NULL,
    token_hash        CHAR(64)     NOT NULL,
    expires_at        DATETIME     NOT NULL,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_website_chat_sessions     PRIMARY KEY (session_id),
    CONSTRAINT fk_wcs_tenant                FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_wcs_conversation          FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_wcs_token_hash            UNIQUE (token_hash),

    INDEX idx_wcs_tenant_expiry (tenant_id, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
