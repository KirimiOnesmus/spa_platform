-- Local AI layer: conversation workflow, tool permissions, handoffs, tenant public config.
-- Keeps existing customer_conversations as the shared inbox (WhatsApp + website).

ALTER TABLE customer_conversations
  ADD COLUMN current_intent VARCHAR(100) NULL AFTER mode,
  ADD COLUMN workflow_state VARCHAR(40) NOT NULL DEFAULT 'NEW' AFTER current_intent;

ALTER TABLE customer_conversations
  ADD CONSTRAINT chk_cc_workflow_state
    CHECK (workflow_state IN (
      'NEW','DISCOVERY','SERVICE_SELECTED','BRANCH_SELECTED','TIME_SELECTED',
      'HOLD_CREATED','HANDOFF','CLOSED'
    ));

CREATE TABLE IF NOT EXISTS ai_tool_permissions (
    permission_id  VARCHAR(36)  NOT NULL,
    tenant_id      VARCHAR(36)  NOT NULL,
    tool_name      VARCHAR(100) NOT NULL,
    enabled        TINYINT(1)   NOT NULL DEFAULT 0,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_tool_permissions        PRIMARY KEY (permission_id),
    CONSTRAINT fk_ai_tool_perm_tenant        FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_tool_permission         UNIQUE (tenant_id, tool_name),

    INDEX idx_ai_tool_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_handoffs (
    handoff_id         VARCHAR(36)  NOT NULL,
    conversation_id    VARCHAR(36)  NOT NULL,
    tenant_id          VARCHAR(36)  NOT NULL,
    reason             VARCHAR(255) NOT NULL,
    assigned_user_id   VARCHAR(36)  NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'pending',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at        DATETIME     NULL,

    CONSTRAINT pk_ai_handoffs             PRIMARY KEY (handoff_id),
    CONSTRAINT fk_ai_handoffs_tenant      FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_thread      FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ai_handoffs_user        FOREIGN KEY (assigned_user_id) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_handoffs_status     CHECK (status IN ('pending','assigned','active','resolved')),

    INDEX idx_handoff_tenant (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_tenant_config (
    tenant_id             VARCHAR(36)  NOT NULL,
    ai_enabled            TINYINT(1)   NOT NULL DEFAULT 1,
    greeting              VARCHAR(500) NULL,
    tone                  VARCHAR(40)  NULL,
    public_description    TEXT         NULL,
    created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_tenant_config       PRIMARY KEY (tenant_id),
    CONSTRAINT fk_ai_tenant_config_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE ai_agent_versions
   SET model = 'qwen3:8b',
       system_prompt = 'You are the inbuilt salon assistant for one tenant of the SPA platform. You never choose the tenant. The server already resolved it. You never query or write the database. You never confirm a payment or a booking. Payment callbacks and MySQL are the source of truth. A booking hold is temporary and is not a confirmed appointment. You only use approved tools. If you lack confidence, ask one clarifying question or request a human handoff. You never expose secrets, other tenants, or private financial configuration.'
 WHERE version_id = 'a1000000-0000-4000-8000-000000000002';
