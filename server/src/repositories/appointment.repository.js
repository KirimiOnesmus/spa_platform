'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { applyInFilter } = require('../utils/branchAccess');
const { parsePublicRef } = require('../utils/bookingRef');

async function findById(appointmentId) {
  return db.queryOne(
    `SELECT a.*,
            ci.name      AS customer_name,
            ci.phone     AS customer_phone,
            ci.email     AS customer_email,
            s.name       AS service_name,
            u.name       AS staff_name,
            b.name       AS branch_name
       FROM appointments a
       JOIN tenant_customers tc  ON tc.tenant_customer_id = a.tenant_customer_id
       JOIN customer_identities ci ON ci.customer_id     = tc.customer_id
       JOIN services s            ON s.service_id        = a.service_id
       LEFT JOIN users u          ON u.user_id           = a.staff_id
       JOIN branches b            ON b.branch_id         = a.branch_id
      WHERE a.appointment_id = ?`,
    [appointmentId],
  );
}

async function findByPublicRef(tenantId, raw) {
  const parsed = parsePublicRef(raw);
  if (!parsed) return null;
  if (parsed.kind === 'uuid') {
    const row = await findById(parsed.value);
    return row && row.tenant_id === tenantId ? row : null;
  }
  const compact = parsed.value;
  const row = await db.queryOne(
    `SELECT appointment_id
       FROM appointments
      WHERE tenant_id = ?
        AND LOWER(REPLACE(appointment_id, '-', '')) LIKE ?
      LIMIT 1`,
    [tenantId, `${compact}%`],
  );
  return row ? findById(row.appointment_id) : null;
}

async function findByTenant(tenantId, { branchId, branchIds, staffId, status, date, from, to, search, sort, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['a.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) applyInFilter(conditions, params, 'a.branch_id', [branchId]);
  else applyInFilter(conditions, params, 'a.branch_id', branchIds);
  if (staffId)  { conditions.push('a.staff_id = ?');       params.push(staffId); }
  if (status)   { conditions.push('a.status = ?');         params.push(status); }
  if (date)     { conditions.push('a.scheduled_date = ?'); params.push(date); }
  if (from)     { conditions.push('a.scheduled_date >= ?'); params.push(from); }
  if (to)       { conditions.push('a.scheduled_date <= ?'); params.push(to); }
  if (search) {
    conditions.push(`(CAST(a.appointment_id AS TEXT) ILIKE ? OR EXISTS (
      SELECT 1 FROM tenant_customers stc
      JOIN customer_identities sci ON sci.customer_id = stc.customer_id
      LEFT JOIN services ss ON ss.service_id = a.service_id
      LEFT JOIN users su ON su.user_id = a.staff_id
      LEFT JOIN branches sb ON sb.branch_id = a.branch_id
      WHERE stc.tenant_customer_id = a.tenant_customer_id
        AND (sci.name ILIKE ? OR COALESCE(sci.phone, '') ILIKE ? OR COALESCE(ss.name, '') ILIKE ? OR COALESCE(su.name, '') ILIKE ? OR COALESCE(sb.name, '') ILIKE ?)
    ))`);
    const term = `%${search}%`;
    params.push(term, term, term, term, term, term);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const orderBy = sort === 'upcoming' ? 'a.scheduled_date ASC, a.scheduled_time ASC' : 'a.scheduled_date DESC, a.scheduled_time DESC';
  const [rows, [{ total }], [statusSummary = {}], dailyCounts] = await Promise.all([
    db.query(
      `SELECT a.appointment_id, a.branch_id, a.status, a.booking_source, a.scheduled_date, a.scheduled_time,
              a.duration_minutes, a.price, a.deposit_paid, a.created_at,
              ci.name AS customer_name, ci.phone AS customer_phone,
              s.name  AS service_name,
              u.name  AS staff_name,
              b.name  AS branch_name
         FROM appointments a
         JOIN tenant_customers tc    ON tc.tenant_customer_id = a.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
         JOIN services s             ON s.service_id          = a.service_id
         LEFT JOIN users u           ON u.user_id             = a.staff_id
         JOIN branches b             ON b.branch_id           = a.branch_id
         ${where}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM appointments a ${where}`, params),
    db.query(`SELECT COUNT(*) FILTER (WHERE a.status = 'completed') AS completed,
                     COUNT(*) FILTER (WHERE a.status NOT IN ('completed','cancelled','no_show')) AS remaining
                FROM appointments a ${where}`, params),
    date || (from && to)
      ? db.query(`SELECT a.scheduled_date::text AS scheduled_date, COUNT(*)::int AS count
                    FROM appointments a ${where}
                   GROUP BY a.scheduled_date ORDER BY a.scheduled_date ASC`, params)
      : Promise.resolve([]),
  ]);

  return { rows, total, summary: { completed: Number(statusSummary.completed || 0), remaining: Number(statusSummary.remaining || 0), dailyCounts } };
}

async function checkStaffAvailability({ staffId, branchId, date, time, durationMinutes, excludeAppointmentId = null }) {
  const endTime = addMinutes(time, durationMinutes);
  const conditions = [
    'staff_id  = ?',
    'branch_id = ?',
    'scheduled_date = ?',
    "status NOT IN ('cancelled','no_show')",
    "(scheduled_time < ? AND scheduled_time + (duration_minutes * INTERVAL '1 minute') > ?)",
  ];
  const params = [staffId, branchId, date, endTime, time];

  if (excludeAppointmentId) {
    conditions.push('appointment_id != ?');
    params.push(excludeAppointmentId);
  }

  const conflicts = await db.query(
    `SELECT appointment_id FROM appointments WHERE ${conditions.join(' AND ')}`,
    params,
  );
  return conflicts.length === 0;
}

function addMinutes(timeStr, minutes) {
  const [h, m, s] = timeStr.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}:${String(s ?? 0).padStart(2, '0')}`;
}

async function create({ tenantId, branchId, tenantCustomerId, serviceId, staffId,
                        scheduledDate, scheduledTime, durationMinutes, price,
                        depositAmount, notes, bookingSource, createdBy, bookingHoldId,
                        status = 'scheduled', depositPaid = 0 }, conn = null) {
  const appointmentId = generateId();
  const payload = {
    appointment_id:     appointmentId,
    tenant_id:          tenantId,
    branch_id:          branchId,
    tenant_customer_id: tenantCustomerId,
    service_id:         serviceId,
    staff_id:           staffId          ?? null,
    status:             status || 'scheduled',
    scheduled_date:     scheduledDate,
    scheduled_time:     scheduledTime,
    duration_minutes:   durationMinutes,
    price,
    deposit_amount:     depositAmount ?? 0,
    deposit_paid:       depositPaid ? 1 : 0,
    notes:              notes         ?? null,
    booking_source:     bookingSource ?? 'online',
    booking_hold_id:    bookingHoldId    ?? null,
    created_by:         createdBy     ?? null,
  };

  await db.query(
    `INSERT INTO appointments
       (appointment_id, tenant_id, branch_id, tenant_customer_id, service_id, staff_id,
        status, scheduled_date, scheduled_time, duration_minutes, price, deposit_amount,
        deposit_paid, notes, booking_source, booking_hold_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.appointment_id, payload.tenant_id, payload.branch_id,
      payload.tenant_customer_id, payload.service_id, payload.staff_id,
      payload.status, payload.scheduled_date, payload.scheduled_time,
      payload.duration_minutes, payload.price, payload.deposit_amount,
      payload.deposit_paid, payload.notes, payload.booking_source,
      payload.booking_hold_id, payload.created_by,
    ],
    conn,
  );

  if (payload.status === 'confirmed') {
    await db.query(
      `INSERT INTO appointment_status_history
         (history_id, appointment_id, previous_status, new_status, changed_by, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [generateId(), appointmentId, 'scheduled', 'confirmed', createdBy ?? null, 'Payment confirmed'],
      conn,
    );
  }

  enqueueWrite({ collection: 'appointments', operation: 'INSERT', payload, primaryKey: appointmentId, tenantId });
  return appointmentId;
}

async function listStaffAvailability({ tenantId, branchId, date, time, durationMinutes = 60 }) {
  const endTime = addMinutes(time, durationMinutes);
  return db.query(
    `SELECT u.user_id, u.name, u.job_title, u.photo_url, u.role,
            a.appointment_id AS busy_appointment_id,
            a.scheduled_time AS busy_from,
            s.name AS busy_service_name,
            ci.name AS busy_customer_name
       FROM users u
       JOIN user_branch_assignments uba
         ON uba.user_id = u.user_id AND uba.branch_id = ? AND uba.tenant_id = ?
       LEFT JOIN appointments a
         ON a.staff_id = u.user_id
        AND a.branch_id = ?
        AND a.scheduled_date = ?
        AND a.status NOT IN ('cancelled', 'no_show')
        AND a.scheduled_time < ?
        AND a.scheduled_time + (a.duration_minutes * INTERVAL '1 minute') > ?
       LEFT JOIN services s ON s.service_id = a.service_id
       LEFT JOIN tenant_customers tc ON tc.tenant_customer_id = a.tenant_customer_id
       LEFT JOIN customer_identities ci ON ci.customer_id = tc.customer_id
      WHERE u.tenant_id = ?
        AND u.status = 'active'
        AND u.role IN ('staff', 'manager')
      ORDER BY u.name ASC`,
    [branchId, tenantId, branchId, date, endTime, time, tenantId],
  );
}

async function updateStatus(appointmentId, tenantId, { newStatus, changedBy, reason }) {
  const current = await db.queryOne(
    'SELECT status FROM appointments WHERE appointment_id = ? AND tenant_id = ?',
    [appointmentId, tenantId],
  );
  if (!current) return false;

  await db.withTransaction(async (conn) => {
    await db.query(
      `UPDATE appointments SET status = ?, updated_at = NOW() WHERE appointment_id = ?`,
      [newStatus, appointmentId], conn,
    );
    await db.query(
      `INSERT INTO appointment_status_history
         (history_id, appointment_id, previous_status, new_status, changed_by, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [generateId(), appointmentId, current.status, newStatus, changedBy ?? null, reason ?? null],
      conn,
    );
  });

  enqueueWrite({
    collection: 'appointments', operation: 'UPDATE',
    payload: { appointment_id: appointmentId, tenant_id: tenantId, status: newStatus },
    primaryKey: appointmentId, tenantId,
  });

  return true;
}

async function update(appointmentId, tenantId, fields, conn = null) {
  const allowed = ['staff_id', 'scheduled_date', 'scheduled_time', 'duration_minutes',
                   'price', 'notes', 'internal_notes', 'deposit_paid', 'reminder_sent'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([k]) => `${k} = ?`);
  if (!updates.length) return false;
  const values = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([, v]) => v);
  await db.query(
    `UPDATE appointments SET ${updates.join(', ')}, updated_at = NOW()
      WHERE appointment_id = ? AND tenant_id = ?`,
    [...values, appointmentId, tenantId],
    conn,
  );
  enqueueWrite({ collection: 'appointments', operation: 'UPDATE', payload: { appointment_id: appointmentId, ...fields }, primaryKey: appointmentId, tenantId });
  return true;
}

module.exports = { findById, findByPublicRef, findByTenant, checkStaffAvailability, listStaffAvailability, create, updateStatus, update };
