'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');
const { normalizePhone } = require('../utils/phone');
const { CONTACT_METHOD_TYPE, CONTACT_METHOD_PURPOSE } = require('../config/constants');

async function listByCustomer(tenantCustomerId, tenantId) {
  return db.query(
    `SELECT contact_method_id, method_type, value, is_primary, purpose, created_at
       FROM customer_contact_methods
      WHERE tenant_customer_id = ? AND tenant_id = ?
      ORDER BY is_primary DESC, method_type ASC`,
    [tenantCustomerId, tenantId],
  );
}

async function upsert({ tenantId, tenantCustomerId, methodType, value, purpose, isPrimary = false }) {
  const normalised = methodType === CONTACT_METHOD_TYPE.EMAIL
    ? String(value || '').trim().toLowerCase()
    : (normalizePhone(value) || String(value || '').trim());
  if (!normalised) return null;

  const existing = await db.queryOne(
    `SELECT contact_method_id FROM customer_contact_methods
      WHERE tenant_id = ? AND tenant_customer_id = ? AND method_type = ? AND value = ?`,
    [tenantId, tenantCustomerId, methodType, normalised],
  );
  if (existing) {
    await db.query(
      `UPDATE customer_contact_methods
          SET purpose = ?, is_primary = GREATEST(is_primary, ?), updated_at = NOW()
        WHERE contact_method_id = ?`,
      [purpose, isPrimary ? 1 : 0, existing.contact_method_id],
    );
    return existing.contact_method_id;
  }

  const contactMethodId = generateId();
  await db.query(
    `INSERT INTO customer_contact_methods
       (contact_method_id, tenant_id, tenant_customer_id, method_type, value, is_primary, purpose)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [contactMethodId, tenantId, tenantCustomerId, methodType, normalised, isPrimary ? 1 : 0, purpose],
  );
  return contactMethodId;
}

async function upsertFromIdentity({ tenantId, tenantCustomerId, phone, email }) {
  if (phone) {
    await upsert({
      tenantId,
      tenantCustomerId,
      methodType: CONTACT_METHOD_TYPE.PHONE,
      value: phone,
      purpose: CONTACT_METHOD_PURPOSE.NOTIFICATION,
      isPrimary: true,
    });
    await upsert({
      tenantId,
      tenantCustomerId,
      methodType: CONTACT_METHOD_TYPE.WHATSAPP,
      value: phone,
      purpose: CONTACT_METHOD_PURPOSE.CONVERSATION,
      isPrimary: true,
    });
  }
  if (email) {
    await upsert({
      tenantId,
      tenantCustomerId,
      methodType: CONTACT_METHOD_TYPE.EMAIL,
      value: email,
      purpose: CONTACT_METHOD_PURPOSE.NOTIFICATION,
    });
  }
}

async function recordPayerContact({ tenantId, paymentId, phone, source = 'stk' }) {
  const normalised = normalizePhone(phone);
  if (!normalised || !paymentId) return null;
  const existing = await db.queryOne(
    'SELECT payer_contact_id FROM payment_payer_contacts WHERE payment_id = ?',
    [paymentId],
  );
  if (existing) return existing.payer_contact_id;
  const payerContactId = generateId();
  await db.query(
    `INSERT INTO payment_payer_contacts (payer_contact_id, tenant_id, payment_id, phone, source)
     VALUES (?, ?, ?, ?, ?)`,
    [payerContactId, tenantId, paymentId, normalised, source],
  ).catch(() => null);
  return payerContactId;
}

module.exports = {
  listByCustomer,
  upsert,
  upsertFromIdentity,
  recordPayerContact,
};
