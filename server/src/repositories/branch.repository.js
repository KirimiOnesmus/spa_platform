'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { BRANCH_TYPE }  = require('../config/constants');
const { stringifyOpeningHours, parseOpeningHours } = require('../utils/openingHours');

const SELECT_COLUMNS = `branch_id, tenant_id, name, location_type, address, town, phone,
            email, description, image_url, opening_hours, timezone,
            min_advance_notice_hours, max_advance_booking_days,
            cancellation_window_hours, is_active, is_public, created_at, updated_at`;

function mapRow(row) {
  if (!row) return row;
  return {
    ...row,
    opening_hours: parseOpeningHours(row.opening_hours),
  };
}

async function demoteOtherMains(tenantId, exceptBranchId) {
  await db.query(
    `UPDATE branches
        SET location_type = 'branch', updated_at = NOW()
      WHERE tenant_id = ?
        AND location_type = 'main'
        AND branch_id <> ?`,
    [tenantId, exceptBranchId],
  );
}

async function findById(branchId) {
  const row = await db.queryOne(
    `SELECT ${SELECT_COLUMNS}
       FROM branches WHERE branch_id = ?`,
    [branchId],
  );
  return mapRow(row);
}

async function findByTenant(tenantId, { activeOnly = true, page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['b.tenant_id = ?'];
  const params     = [tenantId];

  if (activeOnly) { conditions.push('b.is_active = TRUE'); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT b.branch_id, b.tenant_id, b.name, b.location_type, b.address, b.town, b.phone,
              b.email, b.description, b.image_url, b.opening_hours, b.timezone, b.is_active,
              b.is_public, b.created_at,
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
                     CASE pa2.verification_status
                       WHEN 'verified' THEN 1
                       WHEN 'unverified' THEN 2
                       WHEN 'rejected' THEN 3
                       ELSE 4
                     END,
                     pa2.created_at DESC
            LIMIT 1
         )
        ${where}
        ORDER BY (b.location_type = 'main') DESC, b.name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM branches b ${where}`, params),
  ]);

  return { rows: rows.map(mapRow), total };
}

async function create({
  tenantId, ctxTenantId, name, locationType = BRANCH_TYPE.BRANCH, address, town, phone,
  email, description, imageUrl, openingHours,
  timezone = 'Africa/Nairobi',
  minAdvanceNoticeHours = 2, maxAdvanceBookingDays = 90,
  cancellationWindowHours = 24, isPublic = true,
}) {
  const branchId = generateId();
  const resolvedTenantId = tenantId ?? ctxTenantId;
  const type = LOCATION_OR_DEFAULT(locationType);
  const hoursJson = stringifyOpeningHours(openingHours);
  const publicFlag = type === BRANCH_TYPE.WAREHOUSE ? 0 : (isPublic ? 1 : 0);

  const payload = {
    branch_id:                 branchId,
    tenant_id:                 resolvedTenantId,
    name,
    location_type:             type,
    address:                   address || null,
    town:                      town || null,
    phone:                     phone   || null,
    email:                     email   || null,
    description:               description || null,
    image_url:                 imageUrl || null,
    opening_hours:             hoursJson,
    timezone,
    min_advance_notice_hours:  minAdvanceNoticeHours,
    max_advance_booking_days:  maxAdvanceBookingDays,
    cancellation_window_hours: cancellationWindowHours,
    is_active:                 true,
    is_public:                 publicFlag,
  };

  if (type === BRANCH_TYPE.MAIN) {
    await demoteOtherMains(resolvedTenantId, branchId);
  }

  await db.query(
    `INSERT INTO branches
       (branch_id, tenant_id, name, location_type, address, town, phone, email,
        description, image_url, opening_hours, timezone, min_advance_notice_hours,
        max_advance_booking_days, cancellation_window_hours, is_active, is_public)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS JSON), ?, ?, ?, ?, ?, ?)`,
    [
      payload.branch_id, payload.tenant_id, payload.name, payload.location_type,
      payload.address, payload.town, payload.phone, payload.email,
      payload.description, payload.image_url, payload.opening_hours, payload.timezone,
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

function LOCATION_OR_DEFAULT(locationType) {
  if (locationType === BRANCH_TYPE.MAIN || locationType === BRANCH_TYPE.WAREHOUSE) return locationType;
  return BRANCH_TYPE.BRANCH;
}

async function update(branchId, tenantId, fields) {
  const allowed = [
    'name', 'location_type', 'address', 'town', 'phone', 'email', 'description',
    'image_url', 'opening_hours', 'timezone',
    'min_advance_notice_hours', 'max_advance_booking_days',
    'cancellation_window_hours', 'is_active', 'is_public',
  ];

  const next = { ...fields };
  if (next.opening_hours !== undefined) {
    next.opening_hours = stringifyOpeningHours(next.opening_hours);
  }
  if (next.location_type === BRANCH_TYPE.WAREHOUSE && next.is_public === undefined) {
    next.is_public = 0;
  }

  const updates = Object.entries(next)
    .filter(([key]) => allowed.includes(key))
    .map(([key]) => (key === 'opening_hours' ? `${key} = CAST(? AS JSON)` : `${key} = ?`));

  if (updates.length === 0) return false;

  const values = Object.entries(next)
    .filter(([key]) => allowed.includes(key))
    .map(([, val]) => val);

  if (next.location_type === BRANCH_TYPE.MAIN) {
    await demoteOtherMains(tenantId, branchId);
  }

  await db.query(
    `UPDATE branches SET ${updates.join(', ')}, updated_at = NOW()
      WHERE branch_id = ? AND tenant_id = ?`,
    [...values, branchId, tenantId],
  );

  enqueueWrite({
    collection:  'branches',
    operation:   'UPDATE',
    payload:     { branch_id: branchId, tenant_id: tenantId, ...next },
    primaryKey:  branchId,
    tenantId,
  });

  return true;
}

module.exports = { findById, findByTenant, create, update, demoteOtherMains };
