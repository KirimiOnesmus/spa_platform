-- Phase D: AI agent runtime, prompt versions, tool-call audit, public knowledge.

CREATE TABLE IF NOT EXISTS ai_agents (
    agent_id     VARCHAR(36)  NOT NULL,
    tenant_id    VARCHAR(36)  NULL,
    name         VARCHAR(120) NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'active',
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_agents        PRIMARY KEY (agent_id),
    CONSTRAINT fk_ai_agents_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_ai_agents_status CHECK (status IN ('active','disabled')),

    INDEX idx_ai_agents_tenant (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_agent_versions (
    version_id      VARCHAR(36)  NOT NULL,
    agent_id        VARCHAR(36)  NOT NULL,
    version         INT          NOT NULL,
    model           VARCHAR(80)  NOT NULL DEFAULT 'gpt-4o-mini',
    system_prompt   TEXT         NOT NULL,
    is_active       TINYINT(1)   NOT NULL DEFAULT 0,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_agent_versions       PRIMARY KEY (version_id),
    CONSTRAINT fk_ai_agent_versions_agent FOREIGN KEY (agent_id) REFERENCES ai_agents(agent_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_ai_agent_versions       UNIQUE (agent_id, version),

    INDEX idx_ai_agent_versions_active (agent_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_tool_calls (
    tool_call_id     VARCHAR(36)  NOT NULL,
    tenant_id        VARCHAR(36)  NOT NULL,
    conversation_id  VARCHAR(36)  NULL,
    tenant_customer_id VARCHAR(36) NULL,
    tool_name        VARCHAR(80)  NOT NULL,
    input_summary    VARCHAR(500) NULL,
    result_summary   VARCHAR(500) NULL,
    status           VARCHAR(20)  NOT NULL,
    latency_ms       INT          NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_tool_calls          PRIMARY KEY (tool_call_id),
    CONSTRAINT fk_ai_tool_calls_tenant   FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ai_tool_calls_thread   FOREIGN KEY (conversation_id) REFERENCES customer_conversations(conversation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_ai_tool_calls_status  CHECK (status IN ('ok','error','denied')),

    INDEX idx_ai_tool_calls_tenant (tenant_id, created_at),
    INDEX idx_ai_tool_calls_thread (conversation_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_knowledge_documents (
    document_id   VARCHAR(36)  NOT NULL,
    tenant_id     VARCHAR(36)  NULL,
    title         VARCHAR(200) NOT NULL,
    body          TEXT         NOT NULL,
    is_public     TINYINT(1)   NOT NULL DEFAULT 1,
    is_approved   TINYINT(1)   NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_ai_knowledge_documents PRIMARY KEY (document_id),
    CONSTRAINT fk_ai_knowledge_tenant    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_ai_knowledge_public (tenant_id, is_public, is_approved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO ai_agents (agent_id, tenant_id, name, status)
VALUES ('a1000000-0000-4000-8000-000000000001', NULL, 'Public salon assistant', 'active')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO ai_agent_versions (version_id, agent_id, version, model, system_prompt, is_active)
VALUES (
  'a1000000-0000-4000-8000-000000000002',
  'a1000000-0000-4000-8000-000000000001',
  1,
  'gpt-4o-mini',
  'You are the public salon assistant for one tenant only. Never invent services, prices, staff, slots, or payment status. Use tools for live data. A hold is not a booking. Confirm a booking only when a tool shows payment verified and an appointment exists. Holds expire in 10 minutes. If you cannot complete safely, call request_human_handoff. Never expose other tenants, credentials, or private financial reports.',
  1
)
ON DUPLICATE KEY UPDATE system_prompt = VALUES(system_prompt);
