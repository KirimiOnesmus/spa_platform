'use strict';

const holdService = require('../../booking-holds/bookingHold.service');
const aiConfig = require('../../../config/ai');
const { fail, ok, publicHold } = require('./result');

async function create_booking_hold(ctx, args = {}) {
  const branchId = args.branchId || args.branch_id;
  const serviceId = args.serviceId || args.service_id;
  const staffId = args.staffId || args.staff_id;
  const scheduledDate = args.scheduledDate || args.scheduled_date || args.date;
  const scheduledTime = args.scheduledTime || args.scheduled_time || args.time;
  if (!branchId || !serviceId || !staffId || !scheduledDate || !scheduledTime) {
    return fail('branchId, serviceId, staffId, scheduledDate and scheduledTime are required');
  }
  const result = await holdService.createHold({
    ctxTenantId: ctx.tenantId,
    ctxUserId: null,
    ctxUserBranches: null,
    ctxBody: {
      branchId,
      serviceId,
      staffId,
      scheduledDate,
      scheduledTime,
      durationMinutes: args.durationMinutes || args.duration_minutes,
      tenantCustomerId: ctx.tenantCustomerId || args.tenantCustomerId,
      customerPhone: args.customerPhone || args.customer_phone || ctx.channelIdentifier,
      customerName: args.customerName || args.customer_name || ctx.displayName,
      replaceHoldId: args.replaceHoldId || args.replace_hold_id || ctx.holdId || null,
      holdMinutes: args.holdMinutes || aiConfig.draftExpiryMinutes,
    },
  });
  if (!result.success) return fail(result.reason || 'Could not create hold');
  return ok({
    ...publicHold(result.data),
    hold_minutes: aiConfig.draftExpiryMinutes,
    confirmed: false,
    note: 'This is a temporary hold, not a confirmed booking.',
  });
}

async function get_booking_hold(ctx, args = {}) {
  const holdId = args.holdId || args.hold_id;
  if (!holdId) return fail('holdId is required');
  const result = await holdService.getHold({
    ctxTenantId: ctx.tenantId,
    ctxUserBranches: null,
    ctxParams: { holdId },
  });
  if (!result.success) return fail(result.reason || 'Hold not found');
  return ok(publicHold(result.data));
}

async function release_booking_hold(ctx, args = {}) {
  const holdId = args.holdId || args.hold_id;
  if (!holdId) return fail('holdId is required');
  const result = await holdService.releaseHold({
    ctxTenantId: ctx.tenantId,
    ctxUserBranches: null,
    ctxParams: { holdId },
  });
  if (!result.success) return fail(result.reason || 'Could not release hold');
  return ok(result.data);
}

module.exports = { create_booking_hold, get_booking_hold, release_booking_hold };
