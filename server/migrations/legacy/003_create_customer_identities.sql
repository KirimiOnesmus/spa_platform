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
    CONSTRAINT uq_customer_identities_phone UNIQUE KEY  (phone),

    INDEX idx_customer_identities_email     (email)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
