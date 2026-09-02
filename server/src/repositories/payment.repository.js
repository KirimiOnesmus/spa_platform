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
  await db.query(
    `UPDATE payments
        SET status = 'confirmed', gateway_ref = ?, gateway_response = ?,
            confirmed_at = NOW(), confirmed_by = ?, updated_at = NOW()
      WHERE payment_id = ? AND tenant_id = ?`,
    [
      gatewayRef ?? null,
      gatewayResponse ? JSON.stringify(gatewayResponse) : null,
      confirmedBy ?? null,
      paymentId,
      tenantId,
    ],
  );
  enqueueWrite({
    collection: "payments",
    operation: "UPDATE",
    payload: {
      payment_id: paymentId,
      tenant_id: tenantId,
      status: "confirmed",
      gateway_ref: gatewayRef,
    },
    primaryKey: paymentId,
    tenantId,
  });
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
  { status, paymentMethod, branchId, branchIds, page = 1, limit = 20 } = {},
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
  if (branchId) applyInFilter(conditions, params, "p.branch_id", [branchId]);
  else applyInFilter(conditions, params, "p.branch_id", branchIds);

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT p.payment_id, p.branch_id, p.reference_type, p.reference_id, p.amount, p.currency,
              p.payment_method, p.payment_purpose, p.status, p.gateway_ref,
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
  ]);

  return { rows, total };
}

async function findById(paymentId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT * FROM payments WHERE payment_id = ? AND tenant_id = ?`,
    [paymentId, tenantId],
    conn,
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
  findPendingByReference,
  findLatestAttempt,
};
