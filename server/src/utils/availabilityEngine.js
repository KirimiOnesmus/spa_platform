'use strict';

const db = require('../config/database');
const holdRepo = require('../repositories/bookingHold.repository');
const { APPOINTMENT_SOURCE, BOOKING_HOLD_STATUS, LIMITS } = require('../config/constants');
const {
  normalizeTime,
  timeToMinutes,
  minutesToTime,
  addMinutes,
  rangesOverlap,
  weekdayFromDate,
  slotMinutes,
  isCoveredBySchedule,
  overlapsTimeOff,
  slotDateTime,
  addDaysIso,
} = require('./availabilityMath');
const { parseOpeningHours } = require('./openingHours');
const { isPublicHoliday } = require('./publicHoliday');

const OPENING_DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const STAFF_BREAKS = [
  { start: 10 * 60, end: 11 * 60 },
  { start: 13 * 60, end: 14 * 60 },
  { start: 16 * 60, end: 16 * 60 + 30 },
];
const FIRST_BOOKING_OFFSET_MINUTES = 30;

function openingWindowFromBranch(branch, date) {
  if (!branch) return { closed: true, startMin: null, endMin: null };
  const hours = parseOpeningHours(branch.opening_hours);
  const holiday = isPublicHoliday(date, hours.holidayCountry, branch.timezone);
  const day = hours[holiday ? 'sun' : OPENING_DAY_KEYS[weekdayFromDate(date)]];
  if (!day || day.closed) return { closed: true, startMin: null, endMin: null };
  return {
    closed: false,
    startMin: timeToMinutes(`${day.open}:00`),
    endMin: timeToMinutes(`${day.close}:00`),
  };
}

async function countQualifiedStaff({ tenantId, branchId, serviceId, conn } = {}) {
  const row = await db.queryOne(
    `SELECT COUNT(*) AS total
       FROM staff_services ss
       JOIN users u ON u.user_id = ss.user_id AND u.tenant_id = ss.tenant_id AND u.status = 'active'
       JOIN user_branch_assignments uba
         ON uba.user_id = ss.user_id AND uba.branch_id = ss.branch_id AND uba.tenant_id = ss.tenant_id
      WHERE ss.tenant_id = ? AND ss.branch_id = ? AND ss.service_id = ? AND ss.status = 'active'`,
    [tenantId, branchId, serviceId],
    conn,
  );
  return Number(row?.total || 0);
}

async function listBranchStaff({ tenantId, branchId, serviceId = null, conn } = {}) {
  const assigned = serviceId ? await countQualifiedStaff({ tenantId, branchId, serviceId, conn }) : 0;
  if (serviceId && assigned > 0) {
    return db.query(
      `SELECT u.user_id, u.name, u.job_title, u.photo_url, u.role
         FROM users u
         JOIN user_branch_assignments uba
           ON uba.user_id = u.user_id AND uba.branch_id = ? AND uba.tenant_id = ?
         JOIN staff_services ss
           ON ss.user_id = u.user_id AND ss.branch_id = ? AND ss.tenant_id = ?
          AND ss.service_id = ? AND ss.status = 'active'
        WHERE u.tenant_id = ? AND u.status = 'active' AND u.role IN ('staff','manager')
        ORDER BY u.name ASC`,
      [branchId, tenantId, branchId, tenantId, serviceId, tenantId],
      conn,
    );
  }
  return db.query(
    `SELECT u.user_id, u.name, u.job_title, u.photo_url, u.role
       FROM users u
       JOIN user_branch_assignments uba
         ON uba.user_id = u.user_id AND uba.branch_id = ? AND uba.tenant_id = ?
      WHERE u.tenant_id = ? AND u.status = 'active' AND u.role IN ('staff','manager')
      ORDER BY u.name ASC`,
    [branchId, tenantId, tenantId],
    conn,
  );
}

async function evaluateSlot({
  tenantId,
  branchId,
  serviceId,
  staffId,
  date,
  time,
  durationMinutes,
  bookingSource = APPOINTMENT_SOURCE.ONLINE,
  excludeAppointmentId = null,
  excludeHoldId = null,
  lock = false,
  conn = null,
  enforceBusinessHours = true,
} = {}) {
  await holdRepo.expireDue(conn);
  const dateStr = date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
  const scheduledTime = normalizeTime(time);
  const requestedDuration = Number(durationMinutes || 0);

  const branch = await db.queryOne(
    `SELECT branch_id, tenant_id, is_active, min_advance_notice_hours, max_advance_booking_days, opening_hours, timezone
       FROM branches WHERE branch_id = ? AND tenant_id = ?`,
    [branchId, tenantId],
    conn,
  );
  if (!branch) return { ok: false, reason: 'BRANCH_NOT_FOUND' };
  if (!branch.is_active) return { ok: false, reason: 'BRANCH_INACTIVE' };

  const branchService = await db.queryOne(
    `SELECT bs.service_id, bs.is_available,
            COALESCE(bs.custom_duration, s.duration_minutes) AS effective_duration
       FROM branch_services bs
       JOIN services s ON s.service_id = bs.service_id
      WHERE bs.branch_id = ? AND bs.service_id = ? AND bs.tenant_id = ?`,
    [branchId, serviceId, tenantId],
    conn,
  );
  if (!branchService || !branchService.is_available) {
    return { ok: false, reason: 'SERVICE_NOT_AT_BRANCH' };
  }

  let duration = requestedDuration || Number(branchService.effective_duration);

  if (staffId) {
    const assignmentPreview = await db.queryOne(
      `SELECT duration_override_minutes FROM staff_services
        WHERE tenant_id = ? AND branch_id = ? AND user_id = ? AND service_id = ? AND status = 'active'`,
      [tenantId, branchId, staffId, serviceId],
      conn,
    );
    if (assignmentPreview?.duration_override_minutes) {
      duration = Number(assignmentPreview.duration_override_minutes);
    }
  }

  const { startMin, endMin } = slotMinutes(scheduledTime, duration);
  if (enforceBusinessHours) {
    const businessWindow = openingWindowFromBranch(branch, dateStr);
    if (businessWindow.closed) return { ok: false, reason: 'BRANCH_CLOSED' };
    if (
      startMin < businessWindow.startMin + FIRST_BOOKING_OFFSET_MINUTES ||
      endMin > businessWindow.endMin
    ) {
      return { ok: false, reason: 'OUTSIDE_BRANCH_HOURS' };
    }
  }
  if (staffId && STAFF_BREAKS.some((pause) => startMin < pause.end && pause.start < endMin)) {
    return { ok: false, reason: 'STAFF_BREAK' };
  }
  const slotStart = slotDateTime(dateStr, scheduledTime);
  const slotEnd = new Date(slotStart.getTime() + duration * 60_000);

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const slotUtc = Date.UTC(
    Number(dateStr.slice(0, 4)),
    Number(dateStr.slice(5, 7)) - 1,
    Number(dateStr.slice(8, 10)),
  );
  const daysAhead = Math.floor((slotUtc - todayUtc) / 86_400_000);
  if (daysAhead > Number(branch.max_advance_booking_days || 90)) {
    return { ok: false, reason: 'OUTSIDE_BOOKING_WINDOW' };
  }
  if (bookingSource === APPOINTMENT_SOURCE.ONLINE) {
    const minMs = Number(branch.min_advance_notice_hours || 0) * 3_600_000;
    if (slotStart.getTime() < now.getTime() + minMs) {
      return { ok: false, reason: 'OUTSIDE_BOOKING_WINDOW' };
    }
  }

  if (!staffId) {
    return { ok: true, durationMinutes: duration, staffId: null };
  }

  const staff = await db.queryOne(
    `SELECT u.user_id, u.status, u.role
       FROM users u
       JOIN user_branch_assignments uba
         ON uba.user_id = u.user_id AND uba.branch_id = ? AND uba.tenant_id = ?
      WHERE u.user_id = ? AND u.tenant_id = ?`,
    [branchId, tenantId, staffId, tenantId],
    conn,
  );
  if (!staff || staff.status !== 'active') return { ok: false, reason: 'STAFF_NOT_AT_BRANCH' };

  const assignment = await db.queryOne(
    `SELECT staff_service_id, status, duration_override_minutes
       FROM staff_services
      WHERE tenant_id = ? AND branch_id = ? AND user_id = ? AND service_id = ?`,
    [tenantId, branchId, staffId, serviceId],
    conn,
  );
  if (!assignment || assignment.status !== 'active') {
    const assignedCount = await countQualifiedStaff({ tenantId, branchId, serviceId, conn });
    if (assignedCount > 0) {
      return { ok: false, reason: 'STAFF_NOT_QUALIFIED' };
    }
  }
  if (assignment?.duration_override_minutes) {
    duration = Number(assignment.duration_override_minutes);
  }

  const weekday = weekdayFromDate(dateStr);
  const schedules = await db.query(
    `SELECT weekday, start_time, end_time, status
       FROM staff_schedules
      WHERE tenant_id = ? AND branch_id = ? AND user_id = ? AND status = 'active'`,
    [tenantId, branchId, staffId],
    conn,
  );
  if (!schedules.length || !isCoveredBySchedule(schedules, weekday, startMin, endMin)) {
    const timezone = branch.timezone || 'Africa/Nairobi';
    const activeShift = await db.queryOne(
      `SELECT TO_CHAR(clock_in_at AT TIME ZONE ?, 'HH24:MI') AS local_clock_in
         FROM staff_shifts
        WHERE tenant_id = ? AND branch_id = ? AND user_id = ? AND clock_out_at IS NULL
          AND (clock_in_at AT TIME ZONE ?)::date = ?::date
        ORDER BY clock_in_at DESC
        LIMIT 1`,
      [timezone, tenantId, branchId, staffId, timezone, dateStr],
      conn,
    );
    if (!activeShift || startMin < timeToMinutes(activeShift.local_clock_in)) {
      return { ok: false, reason: 'STAFF_NOT_SCHEDULED' };
    }
  }

  const timeOff = await db.query(
    `SELECT starts_at, ends_at, status, branch_id
       FROM staff_time_off
      WHERE tenant_id = ? AND user_id = ? AND status = 'active'
        AND (branch_id IS NULL OR branch_id = ?)
        AND starts_at < ? AND ends_at > ?`,
    [tenantId, staffId, branchId, slotEnd, slotStart],
    conn,
  );
  if (overlapsTimeOff(timeOff, slotStart, slotEnd)) {
    return { ok: false, reason: 'STAFF_ON_LEAVE' };
  }

  const lockSql = lock ? ' FOR UPDATE' : '';
  const endTime = addMinutes(scheduledTime, duration);
  const apptParams = [staffId, branchId, dateStr, endTime, scheduledTime];
  let apptSql = `SELECT appointment_id FROM appointments
      WHERE staff_id = ? AND branch_id = ? AND scheduled_date = ?
        AND status NOT IN ('cancelled','no_show')
        AND scheduled_time < ? AND ADDTIME(scheduled_time, SEC_TO_TIME(duration_minutes * 60)) > ?`;
  if (excludeAppointmentId) {
    apptSql += ' AND appointment_id != ?';
    apptParams.push(excludeAppointmentId);
  }
  const conflicts = await db.query(apptSql + lockSql, apptParams, conn);
  if (conflicts.length) return { ok: false, reason: 'STAFF_BUSY' };

  const holdParams = [tenantId, staffId, dateStr, BOOKING_HOLD_STATUS.ACTIVE, LIMITS.BOOKING_HOLD_MINUTES, endTime, scheduledTime];
  let holdSql = `SELECT hold_id FROM booking_holds
      WHERE tenant_id = ? AND staff_id = ? AND scheduled_date = ?
        AND status = ? AND expires_at > NOW()
        AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)
        AND scheduled_time < ? AND ADDTIME(scheduled_time, SEC_TO_TIME(duration_minutes * 60)) > ?`;
  if (excludeHoldId) {
    holdSql += ' AND hold_id != ?';
    holdParams.push(excludeHoldId);
  }
  const holds = await db.query(holdSql + lockSql, holdParams, conn);
  if (holds.length) return { ok: false, reason: 'HOLD_CONFLICT' };

  return { ok: true, durationMinutes: duration, staffId };
}

async function listStaffForSlot({
  tenantId, branchId, serviceId, date, time, durationMinutes, bookingSource,
  excludeAppointmentId = null, excludeHoldId = null, conn,
} = {}) {
  const members = await listBranchStaff({ tenantId, branchId, serviceId, conn });

  const staff = [];
  for (const member of members) {
    const result = await evaluateSlot({
      tenantId,
      branchId,
      serviceId,
      staffId: member.user_id,
      date,
      time,
      durationMinutes,
      bookingSource,
      excludeAppointmentId,
      excludeHoldId,
      conn,
    });
    staff.push({
      userId: member.user_id,
      name: member.name,
      jobTitle: member.job_title,
      photoUrl: member.photo_url,
      role: member.role,
      isFree: result.ok,
      reason: result.ok ? null : result.reason,
    });
  }
  return staff;
}

async function openingWindow({ tenantId, branchId, date, conn } = {}) {
  const branch = await db.queryOne(
    `SELECT opening_hours, timezone FROM branches WHERE branch_id = ? AND tenant_id = ?`,
    [branchId, tenantId],
    conn,
  );
  return openingWindowFromBranch(branch, date);
}

async function scheduleWindow({ tenantId, branchId, serviceId, date, conn } = {}) {
  const weekday = weekdayFromDate(date);
  const assigned = await countQualifiedStaff({ tenantId, branchId, serviceId, conn });
  const schedules = assigned > 0
    ? await db.query(
      `SELECT ss.start_time, ss.end_time
         FROM staff_schedules ss
         JOIN staff_services svc
           ON svc.user_id = ss.user_id AND svc.branch_id = ss.branch_id AND svc.tenant_id = ss.tenant_id
          AND svc.service_id = ? AND svc.status = 'active'
        WHERE ss.tenant_id = ? AND ss.branch_id = ? AND ss.weekday = ? AND ss.status = 'active'`,
      [serviceId, tenantId, branchId, weekday],
      conn,
    )
    : await db.query(
      `SELECT start_time, end_time
         FROM staff_schedules
        WHERE tenant_id = ? AND branch_id = ? AND weekday = ? AND status = 'active'`,
      [tenantId, branchId, weekday],
      conn,
    );

  const hours = await openingWindow({ tenantId, branchId, date, conn });
  if (hours.closed) return { closed: true, windowStart: hours.startMin, windowEnd: hours.endMin };

  let windowStart = hours.startMin ?? 6 * 60;
  let windowEnd = hours.endMin ?? (21 * 60 + 30);
  if (schedules.length) {
    windowStart = Math.max(windowStart, Math.min(...schedules.map((row) => timeToMinutes(row.start_time))));
    windowEnd = Math.min(windowEnd, Math.max(...schedules.map((row) => timeToMinutes(row.end_time))));
  }

  return { closed: windowEnd <= windowStart, windowStart, windowEnd };
}

async function listOpenSlots({
  tenantId,
  branchId,
  serviceId,
  date,
  stepMinutes = 30,
  bookingSource = APPOINTMENT_SOURCE.ONLINE,
  conn,
} = {}) {
  const preview = await evaluateSlot({
    tenantId,
    branchId,
    serviceId,
    staffId: null,
    date,
    time: '12:00:00',
    bookingSource,
    conn,
    enforceBusinessHours: false,
  });
  if (!preview.ok && preview.reason !== 'OUTSIDE_BOOKING_WINDOW') {
    return { ok: false, reason: preview.reason, slots: [], durationMinutes: null, qualifiedCount: 0 };
  }

  const duration = Number(preview.durationMinutes || 60);
  const qualifiedCount = await countQualifiedStaff({ tenantId, branchId, serviceId, conn });
  const window = await scheduleWindow({ tenantId, branchId, serviceId, date, conn });
  if (window.closed) {
    return { ok: true, durationMinutes: duration, slots: [], reason: 'BRANCH_CLOSED', qualifiedCount };
  }

  const slots = [];
  for (let minute = window.windowStart + FIRST_BOOKING_OFFSET_MINUTES; minute + duration <= window.windowEnd; minute += stepMinutes) {
    const time = minutesToTime(minute);
    const staffRows = await listStaffForSlot({
      tenantId,
      branchId,
      serviceId,
      date,
      time,
      durationMinutes: duration,
      bookingSource,
      conn,
    });
    const free = staffRows.filter((row) => row.isFree).map((row) => ({
      userId: row.userId,
      name: row.name,
    }));
    if (!free.length) continue;
    slots.push({ time, staff: free, freeCount: free.length });
  }

  return { ok: true, durationMinutes: duration, slots, qualifiedCount };
}

async function listOpenSlotsForRange({
  tenantId,
  branchId,
  serviceId,
  fromDate,
  days = 7,
  stepMinutes = 30,
  bookingSource = APPOINTMENT_SOURCE.ONLINE,
  conn,
} = {}) {
  const start = String(fromDate).slice(0, 10);
  const out = [];
  const span = Math.min(14, Math.max(1, Number(days) || 7));
  for (let i = 0; i < span; i += 1) {
    const date = addDaysIso(start, i);
    const open = await listOpenSlots({
      tenantId,
      branchId,
      serviceId,
      date,
      stepMinutes,
      bookingSource,
      conn,
    });
    out.push({
      date,
      durationMinutes: open.durationMinutes,
      qualifiedCount: open.qualifiedCount || 0,
      reason: open.reason || null,
      slots: open.slots || [],
    });
  }
  return { ok: true, days: out };
}

function clockTimes(slots, limit = 8) {
  return (slots || [])
    .map((slot) => String(slot.time || '').slice(0, 5))
    .filter(Boolean)
    .slice(0, limit);
}

module.exports = {
  normalizeTime,
  timeToMinutes,
  addMinutes,
  rangesOverlap,
  weekdayFromDate,
  slotMinutes,
  isCoveredBySchedule,
  overlapsTimeOff,
  slotDateTime,
  addDaysIso,
  evaluateSlot,
  listStaffForSlot,
  listOpenSlots,
  listOpenSlotsForRange,
  countQualifiedStaff,
  clockTimes,
};
