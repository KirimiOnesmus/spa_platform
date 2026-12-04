'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { SHIFT_STATUS, SHIFT_SOURCE } = require('../config/constants');
const { applyInFilter } = require('../utils/branchAccess');

const SHIFT_COLUMNS = `
  s.shift_id, s.tenant_id, s.branch_id, s.user_id, s.card_id,
  s.clock_in_at, s.clock_out_at, s.duration_minutes, s.status, s.source,
  s.clock_in_device_id, s.clock_out_device_id,
  s.edited_by, s.edited_at, s.edit_reason, s.created_at, s.updated_at
`;

// A user has at most one shift without a clock-out. `FOR UPDATE` serialises
// concurrent scans of the same badge so a double tap cannot open two shifts.
async function findOpenByUser(userId, tenantId, connection = null) {
  const lock = connection ? ' FOR UPDATE' : '';
  return db.queryOne(
    `SELECT ${SHIFT_COLUMNS}
       FROM staff_shifts s
      WHERE s.user_id = ? AND s.tenant_id = ? AND s.clock_out_at IS NULL
      ORDER BY s.clock_in_at DESC
      LIMIT 1${lock}`,
    [userId, tenantId],
    connection,
  );
}

async function findById(shiftId, tenantId) {
  return db.queryOne(
    `SELECT ${SHIFT_COLUMNS},
            u.name AS staff_name,
            b.name AS branch_name
       FROM staff_shifts s
       JOIN users u    ON u.user_id   = s.user_id
       JOIN branches b ON b.branch_id = s.branch_id
      WHERE s.shift_id = ? AND s.tenant_id = ?`,
    [shiftId, tenantId],
  );
}

async function findByTenant(tenantId, { branchId, branchIds, userId, status, from, to, search, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['s.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) applyInFilter(conditions, params, 's.branch_id', [branchId]);
  else applyInFilter(conditions, params, 's.branch_id', branchIds);
  if (userId)   { conditions.push('s.user_id = ?');      params.push(userId); }
  if (status)   { conditions.push('s.status = ?');       params.push(status); }
  if (from)     { conditions.push('s.clock_in_at >= ?'); params.push(from); }
  if (to)       { conditions.push('s.clock_in_at <= ?'); params.push(to); }
  if (search) { conditions.push('(u.name ILIKE ? OR b.name ILIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT ${SHIFT_COLUMNS},
              u.name AS staff_name,
              b.name AS branch_name
         FROM staff_shifts s
         JOIN users u    ON u.user_id   = s.user_id
         JOIN branches b ON b.branch_id = s.branch_id
         ${where}
        ORDER BY s.clock_in_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM staff_shifts s JOIN users u ON u.user_id = s.user_id JOIN branches b ON b.branch_id = s.branch_id ${where}`, params),
  ]);

  return { rows, total };
}

async function clockIn({ tenantId, branchId, userId, cardId, deviceId, source = SHIFT_SOURCE.SCAN, clockInAt }, connection = null) {
  const shiftId = generateId();
  const payload = {
    shift_id:           shiftId,
    tenant_id:          tenantId,
    branch_id:          branchId,
    user_id:            userId,
    card_id:            cardId ?? null,
    status:             SHIFT_STATUS.OPEN,
    source,
    clock_in_device_id: deviceId ?? null,
  };

  await db.query(
    `INSERT INTO staff_shifts
       (shift_id, tenant_id, branch_id, user_id, card_id, clock_in_at, status, source, clock_in_device_id)
     VALUES (?, ?, ?, ?, ?, ${clockInAt ? '?' : 'NOW()'}, ?, ?, ?)`,
    clockInAt
      ? [shiftId, tenantId, branchId, userId, cardId ?? null, clockInAt, SHIFT_STATUS.OPEN, source, deviceId ?? null]
      : [shiftId, tenantId, branchId, userId, cardId ?? null, SHIFT_STATUS.OPEN, source, deviceId ?? null],
    connection,
  );

  enqueueWrite({ collection: 'staff_shifts', operation: 'INSERT', payload, primaryKey: shiftId, tenantId });
  return shiftId;
}

// Duration is computed in SQL so the database clock is the single source of truth
// for shift length, regardless of device or app-server clock drift.
async function clockOut(shiftId, tenantId, { deviceId, status = SHIFT_STATUS.CLOSED }, connection = null) {
  const result = await db.query(
    `UPDATE staff_shifts
        SET clock_out_at = NOW(),
            duration_minutes = TIMESTAMPDIFF(MINUTE, clock_in_at, NOW()),
            status = ?,
            clock_out_device_id = ?
      WHERE shift_id = ? AND tenant_id = ? AND clock_out_at IS NULL`,
    [status, deviceId ?? null, shiftId, tenantId],
    connection,
  );

  if (!result.affectedRows) return false;

  enqueueWrite({
    collection: 'staff_shifts', operation: 'UPDATE',
    payload: { shift_id: shiftId, tenant_id: tenantId, status },
    primaryKey: shiftId, tenantId,
  });
  return true;
}

async function applyEdit(shiftId, tenantId, { clockInAt, clockOutAt, editedBy, editReason }) {
  const fields = [];
  const values = [];

  if (clockInAt !== undefined)  { fields.push('clock_in_at = ?');  values.push(clockInAt); }
  if (clockOutAt !== undefined) { fields.push('clock_out_at = ?'); values.push(clockOutAt); }

  if (!fields.length) return false;

  fields.push('status = ?');           values.push(SHIFT_STATUS.EDITED);
  fields.push('edited_by = ?');        values.push(editedBy ?? null);
  fields.push('edit_reason = ?');      values.push(editReason);
  fields.push('edited_at = NOW()');
  // Recomputed from whatever the new bounds are; NULL while a shift stays open.
  fields.push('duration_minutes = CASE WHEN clock_out_at IS NULL THEN NULL ELSE TIMESTAMPDIFF(MINUTE, clock_in_at, clock_out_at) END');

  const result = await db.query(
    `UPDATE staff_shifts SET ${fields.join(', ')} WHERE shift_id = ? AND tenant_id = ?`,
    [...values, shiftId, tenantId],
  );

  if (!result.affectedRows) return false;

  enqueueWrite({
    collection: 'staff_shifts', operation: 'UPDATE',
    payload: { shift_id: shiftId, tenant_id: tenantId, status: SHIFT_STATUS.EDITED },
    primaryKey: shiftId, tenantId,
  });
  return true;
}

// Safety net for badges that never scanned out. Run by the reminder worker.
async function autoCloseStaleShifts(maxDurationHours) {
  const stale = await db.query(
    `SELECT shift_id, tenant_id FROM staff_shifts
      WHERE clock_out_at IS NULL
        AND clock_in_at < DATE_SUB(NOW(), INTERVAL ? HOUR)`,
    [maxDurationHours],
  );

  for (const row of stale) {
    await db.query(
      `UPDATE staff_shifts
          SET clock_out_at = DATE_ADD(clock_in_at, INTERVAL ? HOUR),
              duration_minutes = ? * 60,
              status = ?
        WHERE shift_id = ? AND clock_out_at IS NULL`,
      [maxDurationHours, maxDurationHours, SHIFT_STATUS.AUTO_CLOSED, row.shift_id],
    );
  }

  return stale.length;
}

async function listBreaks(shiftId) {
  return db.query(
    `SELECT break_id, break_type, started_at, ended_at
       FROM shift_breaks WHERE shift_id = ? ORDER BY started_at ASC`,
    [shiftId],
  );
}

async function openBreak({ shiftId, breakType }) {
  const breakId = generateId();
  await db.query(
    `INSERT INTO shift_breaks (break_id, shift_id, break_type, started_at) VALUES (?, ?, ?, NOW())`,
    [breakId, shiftId, breakType],
  );
  return breakId;
}

async function closeBreak(breakId) {
  const result = await db.query(
    `UPDATE shift_breaks SET ended_at = NOW() WHERE break_id = ? AND ended_at IS NULL`,
    [breakId],
  );
  return Boolean(result.affectedRows);
}

async function findOpenBreak(shiftId) {
  return db.queryOne(
    `SELECT break_id, break_type, started_at FROM shift_breaks WHERE shift_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
    [shiftId],
  );
}

function workedMinutes(shift, breaks = []) {
  const start = new Date(shift.clock_in_at).getTime();
  const end = shift.clock_out_at ? new Date(shift.clock_out_at).getTime() : Date.now();
  let breakMs = 0;
  for (const row of breaks) {
    const bStart = new Date(row.started_at).getTime();
    const bEnd = row.ended_at ? new Date(row.ended_at).getTime() : Date.now();
    breakMs += Math.max(0, bEnd - bStart);
  }
  return Math.max(0, Math.round(((end - start) - breakMs) / 60000));
}

async function listOpenByBranches(tenantId, branchIds) {
  const conditions = ['s.tenant_id = ?', 's.clock_out_at IS NULL'];
  const params = [tenantId];
  if (branchIds !== null && branchIds !== undefined) {
    if (!branchIds.length) conditions.push('1 = 0');
    else {
      conditions.push(`s.branch_id IN (${branchIds.map(() => '?').join(',')})`);
      params.push(...branchIds);
    }
  }
  return db.query(
    `SELECT s.shift_id, s.user_id, s.branch_id, s.clock_in_at, u.name, u.job_title, u.role, b.name AS branch_name,
            br.break_id, br.break_type
       FROM staff_shifts s
       JOIN users u ON u.user_id = s.user_id
       JOIN branches b ON b.branch_id = s.branch_id
       LEFT JOIN shift_breaks br ON br.shift_id = s.shift_id AND br.ended_at IS NULL
      WHERE ${conditions.join(' AND ')}
      ORDER BY u.name ASC`,
    params,
  );
}

module.exports = {
  findOpenByUser,
  findById,
  findByTenant,
  clockIn,
  clockOut,
  applyEdit,
  autoCloseStaleShifts,
  listBreaks,
  openBreak,
  closeBreak,
  findOpenBreak,
  workedMinutes,
  listOpenByBranches,
};
