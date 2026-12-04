"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId, encrypt, decrypt } = require("../utils/crypto");
const { applyInFilter } = require("../utils/branchAccess");
const contactMethodRepo = require("./contactMethod.repository");

async function createAccount({
  tenantId,
  branchId,
  provider,
  accountName,
  merchantReference,
  isDefault,
  credentials,
  createdBy,
  verificationStatus = 'unverified',
}) {
  const accountId = generateId();
  const credentialsRef = encrypt(JSON.stringify(credentials ?? {}));

  await db.withTransaction(async (conn) => {
    if (isDefault) {
      await db.query('UPDATE payment_accounts SET is_default = 0, updated_at = NOW() WHERE tenant_id = ?', [tenantId], conn);
    }
    await db.query(
      `INSERT INTO payment_accounts
         (account_id, tenant_id, branch_id, provider, account_name, merchant_reference, credentials_ref, is_default, verification_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [accountId, tenantId, branchId ?? null, provider, accountName, merchantReference ?? null, credentialsRef, isDefault ? 1 : 0, verificationStatus, createdBy ?? null],
      conn,
    );
  });

  enqueueWrite({
    collection: "payment_accounts",
    operation: "INSERT",
    payload: {
      account_id: accountId,
      tenant_id: tenantId,
      provider,
      account_name: accountName,
    },
    primaryKey: accountId,
    tenantId,
  });

  return accountId;
}

async function findAccountsByTenant(tenantId) {
  return db.query(
    `SELECT account_id, tenant_id, branch_id, provider, account_name, merchant_reference,
            is_default, is_active, verification_status, created_at
       FROM payment_accounts
      WHERE tenant_id = ? AND is_active = 1`,
    [tenantId],
  );
}

async function getAccountCredentials(accountId, tenantId) {
  const account = await db.queryOne(
    `SELECT account_id, tenant_id, provider, account_name, credentials_ref, is_active
       FROM payment_accounts
      WHERE account_id = ? AND tenant_id = ?`,
    [accountId, tenantId],
  );

  if (!account) return null;

  return {
    ...account,
    credentials: JSON.parse(decrypt(account.credentials_ref)),
    credentials_ref: undefined,
  };
}

async function createPayment({
  tenantId,
  branchId,
  accountId,
  referenceType,
  referenceId,
  tenantCustomerId,
  amount,
  paymentMethod,
  paymentPurpose,
  payerPhone,
}, conn = null) {
  const paymentId = generateId();
  const payload = {
    payment_id: paymentId,
    tenant_id: tenantId,
    branch_id: branchId ?? null,
    account_id: accountId,
    reference_type: referenceType,
    reference_id: referenceId,
    tenant_customer_id: tenantCustomerId ?? null,
    amount,
    currency: "KES",
    payment_method: paymentMethod,
    payment_purpose: paymentPurpose ?? "full",
    status: "pending",
  };

  await db.query(
    `INSERT INTO payments
       (payment_id, tenant_id, branch_id, account_id, reference_type, reference_id,
        tenant_customer_id, amount, currency, payment_method, payment_purpose, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.payment_id,
      payload.tenant_id,
      payload.branch_id,
      payload.account_id ?? null,
      payload.reference_type,
      payload.reference_id,
      payload.tenant_customer_id,
      payload.amount,
      payload.currency,
      payload.payment_method,
      payload.payment_purpose,
      payload.status,
    ],
    conn,
  );

  if (payerPhone) {
    await db.query(
      'UPDATE payments SET payer_phone = ? WHERE payment_id = ? AND tenant_id = ?',
      [payerPhone, paymentId, tenantId],
      conn,
    ).catch(() => {});
    await contactMethodRepo.recordPayerContact({
      tenantId,
      paymentId,
      phone: payerPhone,
      source: 'stk',
    }).catch(() => {});
    if (tenantCustomerId) {
      await contactMethodRepo.upsertFromIdentity({
        tenantId,
        tenantCustomerId,
        phone: payerPhone,
      }).catch(() => {});
    }
  }

  enqueueWrite({
    collection: "payments",
    operation: "INSERT",
    payload,
    primaryKey: paymentId,
    tenantId,
  });
  return paymentId;
}

async function confirmPayment(
  paymentId,
  tenantId,
  { gatewayRef, gatewayResponse, confirmedBy },
) {
  const result = await db.query(
    `UPDATE payments
        SET status = 'confirmed',
            gateway_ref = COALESCE(?, gateway_ref),
            gateway_response = COALESCE(?, gateway_response),
            confirmed_at = COALESCE(confirmed_at, NOW()),
            confirmed_by = COALESCE(confirmed_by, ?),
            receipt_number = COALESCE(receipt_number, 'RCPT-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(REPLACE(payment_id, '-', ''))),
            receipt_issued_at = COALESCE(receipt_issued_at, NOW()),
            updated_at = NOW()
      WHERE payment_id = ? AND tenant_id = ? AND status IN ('pending', 'confirmed')`,
    [
      gatewayRef ?? null,
      gatewayResponse ? JSON.stringify(gatewayResponse) : null,
      confirmedBy ?? null,
      paymentId,
      tenantId,
    ],
  );
  if (result.affectedRows === 0) return null;
  const confirmedPayment = await findById(paymentId, tenantId);
  enqueueWrite({
    collection: "payments",
    operation: "UPDATE",
    payload: {
      payment_id: paymentId,
      tenant_id: tenantId,
      status: "confirmed",
      gateway_ref: gatewayRef,
      receipt_number: confirmedPayment?.receipt_number,
      receipt_issued_at: confirmedPayment?.receipt_issued_at,
    },
    primaryKey: paymentId,
    tenantId,
  });
  return confirmedPayment;
}

async function findByReference(referenceType, referenceId, tenantId) {
  return db.query(
    `SELECT payment_id, account_id, amount, currency, payment_method, payment_purpose,
            status, gateway_ref, confirmed_at, created_at
       FROM payments
      WHERE reference_type = ? AND reference_id = ? AND tenant_id = ?
      ORDER BY created_at DESC`,
    [referenceType, referenceId, tenantId],
  );
}

async function findByTenant(
  tenantId,
  { status, paymentMethod, branchId, branchIds, search, page = 1, limit = 20 } = {},
) {
  const offset = (page - 1) * limit;
  const conditions = ["p.tenant_id = ?"];
  const params = [tenantId];

  if (status) {
    conditions.push("p.status = ?");
    params.push(status);
  }
  if (paymentMethod) {
    conditions.push("p.payment_method = ?");
    params.push(paymentMethod);
  }
  if (search) {
    conditions.push(`(CAST(p.payment_id AS TEXT) ILIKE ? OR COALESCE(p.receipt_number, '') ILIKE ? OR COALESCE(p.gateway_ref, '') ILIKE ? OR p.payment_method ILIKE ? OR EXISTS (SELECT 1 FROM branches sb WHERE sb.branch_id = p.branch_id AND sb.name ILIKE ?))`);
    const term = `%${search}%`;
    params.push(term, term, term, term, term);
  }
  if (branchId) applyInFilter(conditions, params, "p.branch_id", [branchId]);
  else applyInFilter(conditions, params, "p.branch_id", branchIds);

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }], [summary = {}]] = await Promise.all([
    db.query(
      `SELECT p.payment_id, p.branch_id, p.reference_type, p.reference_id, p.amount, p.currency,
              p.payment_method, p.payment_purpose, p.status, p.gateway_ref,
              p.receipt_number, p.receipt_issued_at,
              p.confirmed_at, p.created_at,
              pa.provider, pa.account_name,
              b.name AS branch_name
         FROM payments p
         LEFT JOIN payment_accounts pa ON pa.account_id = p.account_id
         LEFT JOIN branches b ON b.branch_id = p.branch_id
         ${where}
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM payments p ${where}`, params),
    db.query(`SELECT
      COALESCE(SUM(amount) FILTER (WHERE status = 'confirmed'), 0) AS confirmed_total,
      COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending_total,
      COALESCE(SUM(amount) FILTER (WHERE status = 'confirmed' AND payment_method = 'cash' AND (created_at AT TIME ZONE 'Africa/Nairobi')::date = (NOW() AT TIME ZONE 'Africa/Nairobi')::date), 0) AS cash_today
      FROM payments p ${where}`, params),
  ]);

  return { rows, total, summary };
}

async function findById(paymentId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT * FROM payments WHERE payment_id = ? AND tenant_id = ?`,
    [paymentId, tenantId],
    conn,
  );
}

async function getReceipt(paymentId, tenantId) {
  return db.queryOne(
    `SELECT p.payment_id, p.tenant_id, p.receipt_number, p.receipt_issued_at,
            p.amount, p.currency, p.payment_method, p.payment_purpose, p.status,
            p.reference_type, p.reference_id, p.gateway_ref, p.confirmed_at,
            p.created_at, t.name AS business_name, t.logo_path, t.primary_color, t.secondary_color,
            b.name AS branch_name, b.address AS branch_address, b.town AS branch_town,
            COALESCE(NULLIF(b.phone, ''), owner.phone) AS shop_phone,
            COALESCE(NULLIF(b.email, ''), owner.email) AS shop_email,
            ci.name AS customer_name, ci.phone AS customer_phone,
            COALESCE(s.name, o.order_type, INITCAP(p.reference_type)) AS item_description,
            a.booking_source AS appointment_type,
            a.scheduled_date AS appointment_date, a.scheduled_time AS appointment_time,
            a.duration_minutes AS appointment_duration,
            staff.name AS appointment_staff,
            COALESCE(a.price, o.total_amount, p.amount) AS invoice_total,
            COALESCE(a.price, o.subtotal, p.amount) AS subtotal,
            COALESCE(o.discount_amount, 0) AS discount_amount,
            CASE
              WHEN p.reference_type = 'appointment' THEN (
                SELECT COALESCE(SUM(pay.amount), 0) FROM payments pay
                 WHERE pay.tenant_id = p.tenant_id AND pay.reference_type = p.reference_type
                   AND pay.reference_id = p.reference_id AND pay.status = 'confirmed'
              )
              WHEN p.reference_type = 'order' THEN COALESCE(o.amount_paid, 0)
              ELSE p.amount
            END AS invoice_paid,
            0::numeric AS tax_amount,
            CASE
              WHEN p.reference_type = 'appointment' THEN jsonb_build_array(jsonb_build_object(
                'description', COALESCE(s.name, 'Appointment service'), 'quantity', 1,
                'rate', COALESCE(a.price, p.amount), 'amount', COALESCE(a.price, p.amount)))
              WHEN p.reference_type = 'order' THEN COALESCE((
                SELECT jsonb_agg(jsonb_build_object('description', pr.name, 'quantity', oi.quantity,
                  'rate', oi.unit_price, 'amount', oi.total_price) ORDER BY oi.created_at)
                  FROM order_items oi JOIN products pr ON pr.product_id = oi.product_id
                 WHERE oi.order_id = o.order_id
              ), '[]'::jsonb)
              ELSE jsonb_build_array(jsonb_build_object(
                'description', COALESCE(s.name, o.order_type, INITCAP(p.reference_type)),
                'quantity', 1, 'rate', p.amount, 'amount', p.amount))
            END AS line_items
       FROM payments p
       JOIN tenants t ON t.tenant_id = p.tenant_id
       LEFT JOIN branches b ON b.branch_id = p.branch_id AND b.tenant_id = p.tenant_id
       LEFT JOIN LATERAL (
         SELECT u.phone, u.email FROM users u
          WHERE u.tenant_id = p.tenant_id AND u.role = 'owner'
          ORDER BY u.created_at ASC LIMIT 1
       ) owner ON (1 = 1)
       LEFT JOIN tenant_customers tc ON tc.tenant_customer_id = p.tenant_customer_id AND tc.tenant_id = p.tenant_id
       LEFT JOIN customer_identities ci ON ci.customer_id = tc.customer_id
       LEFT JOIN appointments a ON p.reference_type = 'appointment' AND a.appointment_id = p.reference_id AND a.tenant_id = p.tenant_id
       LEFT JOIN users staff ON staff.user_id = a.staff_id AND staff.tenant_id = p.tenant_id
       LEFT JOIN services s ON s.service_id = a.service_id AND s.tenant_id = p.tenant_id
       LEFT JOIN orders o ON p.reference_type = 'order' AND o.order_id = p.reference_id AND o.tenant_id = p.tenant_id
      WHERE p.payment_id = ? AND p.tenant_id = ?
        AND p.status IN ('confirmed', 'refunded', 'partial_refund')
        AND p.receipt_number IS NOT NULL`,
    [paymentId, tenantId],
  );
}

async function findPendingByReference(referenceType, referenceId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT * FROM payments
      WHERE reference_type = ? AND reference_id = ? AND tenant_id = ? AND status = 'pending'
      ORDER BY created_at DESC
      LIMIT 1`,
    [referenceType, referenceId, tenantId],
    conn,
  );
}

async function findLatestAttempt(paymentId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT * FROM payment_attempts
      WHERE payment_id = ? AND tenant_id = ?
      ORDER BY created_at DESC
      LIMIT 1`,
    [paymentId, tenantId],
    conn,
  );
}

module.exports = {
  createAccount,
  findAccountsByTenant,
  getAccountCredentials,
  createPayment,
  confirmPayment,
  findByReference,
  findByTenant,
  findById,
  getReceipt,
  findPendingByReference,
  findLatestAttempt,
};
