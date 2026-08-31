'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');

async function findById(branchId) {
  return db.queryOne(
    `SELECT branch_id, tenant_id, name, location_type, address, phone,
            email, timezone, min_advance_notice_hours, max_advance_booking_days,
            cancellation_window_hours, is_active, is_public, created_at, updated_at
       FROM branches WHERE branch_id = ?`,
    [branchId],
  );
}

async function findByTenant(tenantId, { activeOnly = true, page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['b.tenant_id = ?'];
  const params     = [tenantId];

  if (activeOnly) { conditions.push('b.is_active = TRUE'); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT b.branch_id, b.tenant_id, b.name, b.location_type, b.address, b.phone,
              b.email, b.timezone, b.is_active, b.is_public, b.created_at,
              pa.account_id AS payment_account_id,
              pa.provider AS payment_provider,
              pa.account_name AS payment_account_name,
              pa.verification_status AS payment_verification_status,
              pa.is_active AS payment_is_active
         FROM branches b
         LEFT JOIN payment_accounts pa ON pa.account_id = (
           SELECT pa2.account_id FROM payment_accounts pa2
            WHERE pa2.tenant_id = b.tenant_id
              AND pa2.is_active = 1
              AND (pa2.branch_id = b.branch_id OR (pa2.branch_id IS NULL AND pa2.is_default = 1))
            ORDER BY (pa2.branch_id = b.branch_id) DESC,
                     FIELD(pa2.verification_status, 'verified', 'unverified', 'rejected'),
                     pa2.created_at DESC
            LIMIT 1
         )
        ${where}
        ORDER BY b.name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM branches b ${where}`, params),
  ]);

  return { rows, total };
}

async function create({
  tenantId, ctxTenantId, name, locationType = 'branch', address, phone,
  email, timezone = 'Africa/Nairobi',
  minAdvanceNoticeHours = 2, maxAdvanceBookingDays = 90,
  cancellationWindowHours = 24, isPublic = true,
}) {
  const branchId = generateId();
  const resolvedTenantId = tenantId ?? ctxTenantId;

  const payload = {
    branch_id:                 branchId,
    tenant_id:                 resolvedTenantId,
    name,
    location_type:             locationType,
    address:                   address ?? null,
    phone:                     phone   ?? null,
    email:                     email   ?? null,
    timezone,
    min_advance_notice_hours:  minAdvanceNoticeHours,
    max_advance_booking_days:  maxAdvanceBookingDays,
    cancellation_window_hours: cancellationWindowHours,
    is_active:                 true,
    is_public:                 isPublic ? 1 : 0,
  };

  await db.query(
    `INSERT INTO branches
       (branch_id, tenant_id, name, location_type, address, phone, email,
        timezone, min_advance_notice_hours, max_advance_booking_days,
        cancellation_window_hours, is_active, is_public)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.branch_id, payload.tenant_id, payload.name, payload.location_type,
      payload.address, payload.phone, payload.email, payload.timezone,
      payload.min_advance_notice_hours, payload.max_advance_booking_days,
      payload.cancellation_window_hours, payload.is_active, payload.is_public,
    ],
  );

  enqueueWrite({
    collection:  'branches',
    operation:   'INSERT',
    payload,
    primaryKey:  branchId,
    tenantId: resolvedTenantId,
  });

  return branchId;
}

async function update(branchId, tenantId, fields) {
  const allowed = [
    'name', 'address', 'phone', 'email', 'timezone',
    'min_advance_notice_hours', 'max_advance_booking_days',
    'cancellation_window_hours', 'is_active', 'is_public',
  ];

  const updates = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([key]) => `${key} = ?`);

  if (updates.length === 0) return false;

  const values = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([, val]) => val);

  await db.query(
    `UPDATE branches SET ${updates.join(', ')}, updated_at = NOW()
      WHERE branch_id = ? AND tenant_id = ?`,
    [...values, branchId, tenantId],
  );

  enqueueWrite({
    collection:  'branches',
    operation:   'UPDATE',
    payload:     { branch_id: branchId, tenant_id: tenantId, ...fields },
    primaryKey:  branchId,
    tenantId,
  });

  return true;
}

module.exports = { findById, findByTenant, create, update };
