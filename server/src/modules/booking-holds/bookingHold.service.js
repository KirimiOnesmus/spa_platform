'use strict';

const db = require('../../config/database');
const holdRepo = require('../../repositories/bookingHold.repository');
const { AUDIT_ACTION, BOOKING_HOLD_STATUS, LIMITS, APPOINTMENT_SOURCE } = require('../../config/constants');
const { hasBranchAccess } = require('../../utils/branchAccess');
const { evaluateSlot, normalizeTime } = require('../../utils/availabilityEngine');

async function releaseActiveHold(tenantId, holdId, conn = null) {
  if (!holdId) return;
  const hold = await holdRepo.findById(holdId, tenantId, conn);
  if (!hold || hold.status !== BOOKING_HOLD_STATUS.ACTIVE) return;
  await holdRepo.setStatus(holdId, tenantId, { status: BOOKING_HOLD_STATUS.RELEASED }, conn);
}

async function listHolds(ctx) {
  const rows = await holdRepo.listActiveByTenant(ctx.ctxTenantId, ctx.ctxQuery);
  return { success: true, data: rows };
}

async function getHold(ctx) {
  const hold = await holdRepo.findById(ctx.ctxParams.holdId, ctx.ctxTenantId);
  if (!hold) return { success: false, reason: 'HOLD_NOT_FOUND' };
  if (!hasBranchAccess(hold.branch_id, ctx.ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  return { success: true, data: hold };
}

async function createHold(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxBody } = ctx;
  const { branchId, serviceId, staffId, scheduledDate, scheduledTime, durationMinutes, tenantCustomerId,
          customerPhone, customerName, customerEmail, replaceHoldId } = ctxBody;
  if (!hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };

  let customerId = tenantCustomerId ?? null;
  if (!customerId && customerPhone) {
    const customerRepo = require('../../repositories/customer.repository');
    const identity = await customerRepo.findOrCreateGlobalIdentity({
      name: customerName || 'Customer',
      phone: customerPhone,
      email: customerEmail,
    });
    const tc = await customerRepo.findOrCreateTenantCustomer({
      tenantId: ctxTenantId,
      customerId: identity.customer_id,
    });
    if (tc.status === 'blocked') return { success: false, reason: 'CUSTOMER_BLOCKED' };
    customerId = tc.tenant_customer_id;
  }

  return db.withTransaction(async (conn) => {
    await holdRepo.expireDue(conn);
    await releaseActiveHold(ctxTenantId, replaceHoldId, conn);
    const slot = await evaluateSlot({
      tenantId: ctxTenantId,
      branchId,
      serviceId,
      staffId,
      date: scheduledDate,
      time: scheduledTime,
      durationMinutes,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
      lock: true,
      conn,
    });
    if (!slot.ok) return { success: false, reason: slot.reason };

    const holdId = await holdRepo.create({
      tenantId: ctxTenantId,
      branchId,
      tenantCustomerId: customerId,
      serviceId,
      staffId,
      scheduledDate,
      scheduledTime: normalizeTime(scheduledTime),
      durationMinutes: slot.durationMinutes,
      holdMinutes: ctxBody.holdMinutes || LIMITS.BOOKING_HOLD_MINUTES,
      createdBy: ctxUserId,
    }, conn);

    return {
      success: true,
      data: await holdRepo.findById(holdId, ctxTenantId, conn),
      audit: {
        action: AUDIT_ACTION.BOOKING_HOLD_CREATED,
        targetType: 'booking_hold',
        targetId: holdId,
        changes: { branchId, serviceId, staffId, scheduledDate, scheduledTime },
      },
    };
  });
}

async function releaseHold(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
  const hold = await holdRepo.findById(ctxParams.holdId, ctxTenantId);
  if (!hold) return { success: false, reason: 'HOLD_NOT_FOUND' };
  if (!hasBranchAccess(hold.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  if (hold.status === BOOKING_HOLD_STATUS.ACTIVE) {
    await holdRepo.setStatus(hold.hold_id, ctxTenantId, { status: BOOKING_HOLD_STATUS.RELEASED });
  }
  return {
    success: true,
    data: { holdId: hold.hold_id, status: BOOKING_HOLD_STATUS.RELEASED },
    audit: {
      action: AUDIT_ACTION.BOOKING_HOLD_RELEASED,
      targetType: 'booking_hold',
      targetId: hold.hold_id,
    },
  };
}

async function expireDueHolds() {
  return holdRepo.expireDue();
}

module.exports = {
  listHolds,
  getHold,
  createHold,
  releaseHold,
  expireDueHolds,
};
