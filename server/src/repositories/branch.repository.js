'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');

async function findById(branchId) {
  return db.queryOne(
    `SELECT branch_id, tenant_id, name, location_type, address, phone,
            email, timezone, min_advance_notice_hours, max_advance_booking_days,
            cancellation_window_hours, is_active, created_at, updated_at
       FROM branches WHERE branch_id = ?`,
    [branchId],
  );
}

async function findByTenant(tenantId, { activeOnly = true, page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['tenant_id = ?'];
  const params     = [tenantId];

  if (activeOnly) { conditions.push('is_active = TRUE'); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT branch_id, tenant_id, name, location_type, address, phone,
              email, timezone, is_active, created_at
         FROM branches ${where}
        ORDER BY name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM branches ${where}`, params),
  ]);

  return { rows, total };
}

async function create({
  tenantId, name, locationType = 'branch', address, phone,
  email, timezone = 'Africa/Nairobi',
  minAdvanceNoticeHours = 2, maxAdvanceBookingDays = 90,
  cancellationWindowHours = 24,
}) {
  const branchId = generateId();

  const payload = {
    branch_id:                 branchId,
    tenant_id:                 tenantId,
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
  };

  await db.query(
    `INSERT INTO branches
       (branch_id, tenant_id, name, location_type, address, phone, email,
        timezone, min_advance_notice_hours, max_advance_booking_days,
        cancellation_window_hours, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.branch_id, payload.tenant_id, payload.name, payload.location_type,
      payload.address, payload.phone, payload.email, payload.timezone,
      payload.min_advance_notice_hours, payload.max_advance_booking_days,
      payload.cancellation_window_hours, payload.is_active,
    ],
  );

  enqueueWrite({
    collection:  'branches',
    operation:   'INSERT',
    payload,
    primaryKey:  branchId,
    tenantId,
  });

  return branchId;
}

async function update(branchId, tenantId, fields) {
  const allowed = [
    'name', 'address', 'phone', 'email', 'timezone',
    'min_advance_notice_hours', 'max_advance_booking_days',
    'cancellation_window_hours', 'is_active',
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
