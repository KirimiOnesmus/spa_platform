'use strict';

const {
  listStaffForSlot,
  listOpenSlots,
  listOpenSlotsForRange,
  countQualifiedStaff,
  clockTimes,
} = require('../../../utils/availabilityEngine');
const { APPOINTMENT_SOURCE } = require('../../../config/constants');
const { fail, ok } = require('./result');

function slotArgs(args = {}) {
  return {
    branchId: args.branchId || args.branch_id,
    serviceId: args.serviceId || args.service_id,
    date: args.date || args.scheduledDate || args.scheduled_date,
    time: args.time || args.scheduledTime || args.scheduled_time || null,
    durationMinutes: args.durationMinutes || args.duration_minutes,
    excludeHoldId: args.excludeHoldId || args.exclude_hold_id || null,
  };
}

function suggestionDays(range, limit = 5) {
  const days = [];
  for (const day of range.days || []) {
    const times = clockTimes(day.slots, 4);
    if (!times.length) continue;
    days.push({ date: day.date, times });
    if (days.length >= limit) break;
  }
  return days;
}

async function weekAlternatives({ tenantId, branchId, serviceId, fromDate, skipDate = null }) {
  const range = await listOpenSlotsForRange({
    tenantId,
    branchId,
    serviceId,
    fromDate,
    days: 7,
    bookingSource: APPOINTMENT_SOURCE.ONLINE,
  });
  const days = (range.days || []).filter((day) => day.date !== skipDate);
  return suggestionDays({ days });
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
  if (!branchId || !serviceId || !date) {
    return fail('branchId, serviceId and date are required');
  }

  const qualifiedCount = await countQualifiedStaff({
    tenantId: ctx.tenantId,
    branchId,
    serviceId,
  });

  if (!time) {
    const open = await listOpenSlots({
      tenantId: ctx.tenantId,
      branchId,
      serviceId,
      date,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    });
    let suggestions = clockTimes(open.slots, 8);
    let suggestionsByDay = [];
    if (!suggestions.length) {
      suggestionsByDay = await weekAlternatives({
        tenantId: ctx.tenantId,
        branchId,
        serviceId,
        fromDate: date,
        skipDate: suggestions.length ? null : date,
      });
    }
    return ok({
      available: suggestions.length > 0,
      branch_id: branchId,
      service_id: serviceId,
      date,
      time: null,
      duration_minutes: open.durationMinutes,
      total_qualified: qualifiedCount || open.qualifiedCount || 0,
      free_count: 0,
      reasons: open.reason ? [open.reason] : [],
      suggestions,
      suggestions_by_day: suggestionsByDay,
      staff: [],
    });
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
  let suggestionsByDay = [];
  if (!free.length) {
    const open = await listOpenSlots({
      tenantId: ctx.tenantId,
      branchId,
      serviceId,
      date,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    });
    suggestions = clockTimes(open.slots, 8).filter((slot) => slot !== String(time).slice(0, 5));
    if (!suggestions.length) {
      suggestionsByDay = await weekAlternatives({
        tenantId: ctx.tenantId,
        branchId,
        serviceId,
        fromDate: date,
        skipDate: date,
      });
    }
  }
  return ok({
    available: free.length > 0,
    branch_id: branchId,
    service_id: serviceId,
    date,
    time,
    duration_minutes: durationMinutes || null,
    total_qualified: qualifiedCount,
    free_count: free.length,
    reasons,
    suggestions,
    suggestions_by_day: suggestionsByDay,
    staff: free.map((row) => ({ staff_id: row.userId, name: row.name })),
  });
}

module.exports = { check_staff_availability, check_service_availability };
