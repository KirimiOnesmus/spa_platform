'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { normalizePhone } = require('../utils/phone');

async function findOrCreateGlobalIdentity({ name, phone, email }) {
  const normalised = normalizePhone(phone) || phone;
  let identity = await db.queryOne(
    'SELECT customer_id, name, phone, email FROM customer_identities WHERE phone = ?',
    [normalised],
  );

  if (!identity) {
    const customerId = generateId();
    await db.query(
      `INSERT INTO customer_identities (customer_id, name, phone, email)
       VALUES (?, ?, ?, ?)`,
      [customerId, name, normalised, email ?? null],
    );
    enqueueWrite({ collection: 'customer_identities', operation: 'INSERT', payload: { customer_id: customerId, name, phone: normalised, email }, primaryKey: customerId, tenantId: 'platform' });
    identity = { customer_id: customerId, name, phone: normalised, email };
  }

  return identity;
}

async function findOrCreateTenantCustomer({ tenantId, customerId }) {
  let tc = await db.queryOne(
    'SELECT tenant_customer_id, status FROM tenant_customers WHERE tenant_id = ? AND customer_id = ?',
    [tenantId, customerId],
  );

  if (!tc) {
    const tenantCustomerId = generateId();
    await db.query(
      `INSERT INTO tenant_customers (tenant_customer_id, tenant_id, customer_id, first_visit_at)
       VALUES (?, ?, ?, NOW())`,
      [tenantCustomerId, tenantId, customerId],
    );
    enqueueWrite({ collection: 'tenant_customers', operation: 'INSERT', payload: { tenant_customer_id: tenantCustomerId, tenant_id: tenantId, customer_id: customerId }, primaryKey: tenantCustomerId, tenantId });
    tc = { tenant_customer_id: tenantCustomerId, status: 'active' };
  }

  return tc;
}

async function findByTenant(tenantId, { search, status, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['tc.tenant_id = ?'];
  const params     = [tenantId];

  if (status) { conditions.push('tc.status = ?'); params.push(status); }
  if (search) {
    conditions.push('(ci.name LIKE ? OR ci.phone LIKE ? OR ci.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT tc.tenant_customer_id, tc.status, tc.marketing_consent,
              tc.first_visit_at, tc.last_visit_at,
              ci.customer_id, ci.name, ci.phone, ci.email
         FROM tenant_customers tc
         JOIN customer_identities ci ON ci.customer_id = tc.customer_id
         ${where}
        ORDER BY tc.last_visit_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(
      `SELECT COUNT(*) AS total FROM tenant_customers tc
         JOIN customer_identities ci ON ci.customer_id = tc.customer_id ${where}`,
      params,
    ),
  ]);

  return { rows, total };
}

async function findTenantCustomerById(tenantCustomerId, tenantId) {
  return db.queryOne(
    `SELECT tc.tenant_customer_id, tc.tenant_id, tc.status, tc.marketing_consent,
            tc.first_visit_at, tc.last_visit_at, tc.notes,
            ci.customer_id, ci.name, ci.phone, ci.email
       FROM tenant_customers tc
       JOIN customer_identities ci ON ci.customer_id = tc.customer_id
      WHERE tc.tenant_customer_id = ? AND tc.tenant_id = ?`,
    [tenantCustomerId, tenantId],
  );
}

async function updateLastVisit(tenantCustomerId) {
  await db.query(
    'UPDATE tenant_customers SET last_visit_at = NOW() WHERE tenant_customer_id = ?',
    [tenantCustomerId],
  );
}

async function update(tenantCustomerId, tenantId, fields) {
  const allowed = ['status', 'marketing_consent', 'notes'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([k]) => `${k} = ?`);
  if (!updates.length) return false;
  const values = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([, v]) => v);
  await db.query(
    `UPDATE tenant_customers SET ${updates.join(', ')}, updated_at = NOW()
      WHERE tenant_customer_id = ? AND tenant_id = ?`,
    [...values, tenantCustomerId, tenantId],
  );
  enqueueWrite({ collection: 'tenant_customers', operation: 'UPDATE', payload: { tenant_customer_id: tenantCustomerId, tenant_id: tenantId, ...fields }, primaryKey: tenantCustomerId, tenantId });
  return true;
}

async function getAppointmentHistory(tenantCustomerId, tenantId, { page = 1, limit = 10 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([db.query(
    `SELECT a.appointment_id, a.scheduled_date, a.scheduled_time,
            a.status, a.price, a.deposit_paid,
            s.name AS service_name,
            b.name AS branch_name,
            u.name AS staff_name
       FROM appointments a
       JOIN services  s ON s.service_id = a.service_id
       JOIN branches  b ON b.branch_id  = a.branch_id
       LEFT JOIN users u ON u.user_id   = a.staff_id
      WHERE a.tenant_customer_id = ? AND a.tenant_id = ?
      ORDER BY a.scheduled_date DESC
      LIMIT ? OFFSET ?`,
    [tenantCustomerId, tenantId, limit, offset],
  ), db.query('SELECT COUNT(*) AS total FROM appointments WHERE tenant_customer_id = ? AND tenant_id = ?', [tenantCustomerId, tenantId])]);
  return { rows, total };
}

module.exports = {
  findOrCreateGlobalIdentity,
  findOrCreateTenantCustomer,
  findByTenant,
  findTenantCustomerById,
  updateLastVisit,
  update,
  getAppointmentHistory,
};
