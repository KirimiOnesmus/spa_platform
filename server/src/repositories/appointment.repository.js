'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');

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

async function findByTenant(tenantId, { branchId, staffId, status, date, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['a.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) { conditions.push('a.branch_id = ?');      params.push(branchId); }
  if (staffId)  { conditions.push('a.staff_id = ?');       params.push(staffId); }
  if (status)   { conditions.push('a.status = ?');         params.push(status); }
  if (date)     { conditions.push('a.scheduled_date = ?'); params.push(date); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT a.appointment_id, a.branch_id, a.status, a.scheduled_date, a.scheduled_time,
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
        ORDER BY a.scheduled_date DESC, a.scheduled_time DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM appointments a ${where}`, params),
  ]);

  return { rows, total };
}

async function checkStaffAvailability({ staffId, branchId, date, time, durationMinutes, excludeAppointmentId = null }) {
  const endTime = addMinutes(time, durationMinutes);
  const conditions = [
    'staff_id  = ?',
    'branch_id = ?',
    'scheduled_date = ?',
    "status NOT IN ('cancelled','no_show')",
    '(scheduled_time < ? AND ADDTIME(scheduled_time, SEC_TO_TIME(duration_minutes * 60)) > ?)',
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
                        depositAmount, notes, createdBy }) {
  const appointmentId = generateId();
  const payload = {
    appointment_id:     appointmentId,
    tenant_id:          tenantId,
    branch_id:          branchId,
    tenant_customer_id: tenantCustomerId,
    service_id:         serviceId,
    staff_id:           staffId          ?? null,
    status:             'scheduled',
    scheduled_date:     scheduledDate,
    scheduled_time:     scheduledTime,
    duration_minutes:   durationMinutes,
    price,
    deposit_amount:     depositAmount ?? 0,
    deposit_paid:       0,
    notes:              notes         ?? null,
    created_by:         createdBy     ?? null,
  };

  await db.query(
    `INSERT INTO appointments
       (appointment_id, tenant_id, branch_id, tenant_customer_id, service_id, staff_id,
        status, scheduled_date, scheduled_time, duration_minutes, price, deposit_amount,
        deposit_paid, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.appointment_id, payload.tenant_id, payload.branch_id,
      payload.tenant_customer_id, payload.service_id, payload.staff_id,
      payload.status, payload.scheduled_date, payload.scheduled_time,
      payload.duration_minutes, payload.price, payload.deposit_amount,
      payload.deposit_paid, payload.notes, payload.created_by,
    ],
  );

  enqueueWrite({ collection: 'appointments', operation: 'INSERT', payload, primaryKey: appointmentId, tenantId });
  return appointmentId;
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

async function update(appointmentId, tenantId, fields) {
  const allowed = ['staff_id', 'scheduled_date', 'scheduled_time', 'duration_minutes',
                   'price', 'notes', 'internal_notes', 'deposit_paid', 'reminder_sent'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([k]) => `${k} = ?`);
  if (!updates.length) return false;
  const values = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([, v]) => v);
  await db.query(
    `UPDATE appointments SET ${updates.join(', ')}, updated_at = NOW()
      WHERE appointment_id = ? AND tenant_id = ?`,
    [...values, appointmentId, tenantId],
  );
  enqueueWrite({ collection: 'appointments', operation: 'UPDATE', payload: { appointment_id: appointmentId, ...fields }, primaryKey: appointmentId, tenantId });
  return true;
}

module.exports = { findById, findByTenant, checkStaffAvailability, create, updateStatus, update };
