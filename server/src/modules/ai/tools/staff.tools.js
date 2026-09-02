'use strict';

const { listStaffForSlot, listOpenSlots } = require('../../../utils/availabilityEngine');
const { APPOINTMENT_SOURCE } = require('../../../config/constants');
const { fail, ok } = require('./result');

function slotArgs(args = {}) {
  return {
    branchId: args.branchId || args.branch_id,
    serviceId: args.serviceId || args.service_id,
    date: args.date || args.scheduledDate || args.scheduled_date,
    time: args.time || args.scheduledTime || args.scheduled_time,
    durationMinutes: args.durationMinutes || args.duration_minutes,
    excludeHoldId: args.excludeHoldId || args.exclude_hold_id || null,
  };
}

async function check_staff_availability(ctx, args = {}) {
  const { branchId, serviceId, date, time, durationMinutes, excludeHoldId } = slotArgs(args);
  if (!branchId || !serviceId || !date || !time) {
    return fail('branchId, serviceId, date and time are required');
  }
  const staff = await listStaffForSlot({
    tenantId: ctx.tenantId,
    branchId,
    serviceId,
    date,
    time,
    durationMinutes,
    bookingSource: APPOINTMENT_SOURCE.ONLINE,
    excludeHoldId,
  });
  return ok(staff.map((row) => ({
    staff_id: row.userId,
    name: row.name,
    job_title: row.jobTitle,
    is_free: row.isFree,
    reason: row.reason,
  })));
}

async function check_service_availability(ctx, args = {}) {
  const { branchId, serviceId, date, time, durationMinutes, excludeHoldId } = slotArgs(args);
  if (!branchId || !serviceId || !date || !time) {
    return fail('branchId, serviceId, date and time are required');
  }
  const staff = await listStaffForSlot({
    tenantId: ctx.tenantId,
    branchId,
    serviceId,
    date,
    time,
    durationMinutes,
    bookingSource: APPOINTMENT_SOURCE.ONLINE,
    excludeHoldId,
  });
  const free = staff.filter((row) => row.isFree);
  const reasons = [...new Set(staff.filter((row) => !row.isFree).map((row) => row.reason).filter(Boolean))];
  let suggestions = [];
  if (!free.length) {
    const open = await listOpenSlots({
      tenantId: ctx.tenantId,
      branchId,
      serviceId,
      date,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    });
    suggestions = (open.slots || [])
      .map((slot) => String(slot.time || '').slice(0, 5))
      .filter(Boolean)
      .slice(0, 6);
  }
  return ok({
    available: free.length > 0,
    branch_id: branchId,
    service_id: serviceId,
    date,
    time,
    reasons,
    suggestions,
    staff: free.map((row) => ({ staff_id: row.userId, name: row.name })),
  });
}

module.exports = { check_staff_availability, check_service_availability };
