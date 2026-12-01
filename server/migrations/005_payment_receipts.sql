ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(64),
  ADD COLUMN IF NOT EXISTS receipt_issued_at TIMESTAMPTZ;

UPDATE payments
   SET receipt_number = 'RCPT-' || TO_CHAR(COALESCE(confirmed_at, created_at), 'YYYYMMDD') || '-' || UPPER(REPLACE(payment_id, '-', '')),
       receipt_issued_at = COALESCE(receipt_issued_at, confirmed_at, created_at)
 WHERE status = 'confirmed'
   AND receipt_number IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_tenant_receipt
  ON payments (tenant_id, receipt_number)
  WHERE receipt_number IS NOT NULL;

UPDATE notification_templates
   SET body = REPLACE(body, 'Ref: {{reference}}.', 'Receipt: {{receipt_number}}. Ref: {{reference}}.')
 WHERE tenant_id IS NULL
   AND template_key IN ('payment.received', 'payment.deposit_received')
   AND POSITION('{{receipt_number}}' IN body) = 0
   AND POSITION('Ref: {{reference}}.' IN body) > 0;
