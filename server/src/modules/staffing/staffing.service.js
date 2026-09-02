'use strict';

const staffServiceRepo = require('../../repositories/staffService.repository');
const staffScheduleRepo = require('../../repositories/staffSchedule.repository');
const staffTimeOffRepo = require('../../repositories/staffTimeOff.repository');
const userRepo = require('../../repositories/user.repository');
const branchRepo = require('../../repositories/branch.repository');
const serviceRepo = require('../../repositories/service.repository');
const { AUDIT_ACTION, STAFF_ASSIGNMENT_STATUS } = require('../../config/constants');
const { hasBranchAccess } = require('../../utils/branchAccess');
const { normalizeTime } = require('../../utils/availabilityMath');

async function assertStaffInTenant(userId, tenantId) {
  const user = await userRepo.findById(userId);
  if (!user || user.tenant_id !== tenantId) return { ok: false, reason: 'STAFF_NOT_FOUND' };
  if (!['staff', 'manager'].includes(user.role)) return { ok: false, reason: 'STAFF_ROLE_INVALID' };
  return { ok: true, user };
}

async function assertBranch(branchId, tenantId, userBranches) {
  if (!hasBranchAccess(branchId, userBranches)) return { ok: false, reason: 'BRANCH_FORBIDDEN' };
  const branch = await branchRepo.findById(branchId);
  if (!branch || branch.tenant_id !== tenantId) return { ok: false, reason: 'BRANCH_NOT_FOUND' };
  return { ok: true, branch };
}

async function listStaffServices(ctx) {
  const { ctxTenantId, ctxQuery } = ctx;
  const rows = await staffServiceRepo.listByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows };
}

async function assignStaffService(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxBody } = ctx;
  const { userId, branchId, serviceId, durationOverrideMinutes, priceOverrideKes } = ctxBody;

  const staff = await assertStaffInTenant(userId, ctxTenantId);
  if (!staff.ok) return { success: false, reason: staff.reason };
  const branch = await assertBranch(branchId, ctxTenantId, ctxUserBranches);
  if (!branch.ok) return { success: false, reason: branch.reason };

  const branches = await userRepo.getBranchAssignments(userId);
  if (!branches.some((row) => row.branch_id === branchId)) {
    return { success: false, reason: 'STAFF_NOT_AT_BRANCH' };
  }

  const atBranch = await serviceRepo.findByBranch(branchId, ctxTenantId);
  if (!atBranch.some((row) => row.service_id === serviceId && (row.is_available ?? 1))) {
    return { success: false, reason: 'SERVICE_NOT_AT_BRANCH' };
  }

  const existing = await staffServiceRepo.findAssignment(ctxTenantId, branchId, userId, serviceId);
  if (existing) {
    await staffServiceRepo.update(existing.staff_service_id, ctxTenantId, {
      status: STAFF_ASSIGNMENT_STATUS.ACTIVE,
      duration_override_minutes: durationOverrideMinutes ?? existing.duration_override_minutes,
      price_override_kes: priceOverrideKes ?? existing.price_override_kes,
    });
    return {
      success: true,
      data: await staffServiceRepo.findById(existing.staff_service_id, ctxTenantId),
      audit: {
        action: AUDIT_ACTION.STAFF_SERVICE_UPDATED,
        targetType: 'staff_service',
        targetId: existing.staff_service_id,
        changes: { userId, branchId, serviceId },
      },
    };
  }

  const staffServiceId = await staffServiceRepo.create({
    tenantId: ctxTenantId,
    branchId,
    userId,
    serviceId,
    durationOverrideMinutes: durationOverrideMinutes ?? null,
    priceOverrideKes: priceOverrideKes ?? null,
  });

  return {
    success: true,
    data: await staffServiceRepo.findById(staffServiceId, ctxTenantId),
    audit: {
      action: AUDIT_ACTION.STAFF_SERVICE_ASSIGNED,
      targetType: 'staff_service',
      targetId: staffServiceId,
      changes: { userId, branchId, serviceId },
    },
  };
}

async function updateStaffService(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  const row = await staffServiceRepo.findById(ctxParams.staffServiceId, ctxTenantId);
  if (!row) return { success: false, reason: 'ASSIGNMENT_NOT_FOUND' };
  if (!hasBranchAccess(row.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };

  const fields = {};
  if (ctxBody.status !== undefined) fields.status = ctxBody.status;
  if (ctxBody.durationOverrideMinutes !== undefined) fields.duration_override_minutes = ctxBody.durationOverrideMinutes;
  if (ctxBody.priceOverrideKes !== undefined) fields.price_override_kes = ctxBody.priceOverrideKes;

  await staffServiceRepo.update(row.staff_service_id, ctxTenantId, fields);
  return {
    success: true,
    data: await staffServiceRepo.findById(row.staff_service_id, ctxTenantId),
    audit: {
      action: AUDIT_ACTION.STAFF_SERVICE_UPDATED,
      targetType: 'staff_service',
      targetId: row.staff_service_id,
      changes: fields,
    },
  };
}

async function removeStaffService(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
  const row = await staffServiceRepo.findById(ctxParams.staffServiceId, ctxTenantId);
  if (!row) return { success: false, reason: 'ASSIGNMENT_NOT_FOUND' };
  if (!hasBranchAccess(row.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  await staffServiceRepo.remove(row.staff_service_id, ctxTenantId);
  return { success: true, data: { staffServiceId: row.staff_service_id, removed: true } };
}

async function listSchedules(ctx) {
  const rows = await staffScheduleRepo.listByTenant(ctx.ctxTenantId, ctx.ctxQuery);
  return { success: true, data: rows };
}

async function createSchedule(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxBody } = ctx;
  const { userId, branchId, weekday, startTime, endTime } = ctxBody;
  const start = normalizeTime(startTime);
  const end = normalizeTime(endTime);
  if (end <= start) return { success: false, reason: 'SCHEDULE_INVALID_SPAN' };

  const staff = await assertStaffInTenant(userId, ctxTenantId);
  if (!staff.ok) return { success: false, reason: staff.reason };
  const branch = await assertBranch(branchId, ctxTenantId, ctxUserBranches);
  if (!branch.ok) return { success: false, reason: branch.reason };

  try {
    const scheduleId = await staffScheduleRepo.create({
      tenantId: ctxTenantId, branchId, userId, weekday, startTime: start, endTime: end,
    });
    return {
      success: true,
      data: await staffScheduleRepo.findById(scheduleId, ctxTenantId),
      audit: {
        action: AUDIT_ACTION.STAFF_SCHEDULE_SAVED,
        targetType: 'staff_schedule',
        targetId: scheduleId,
        changes: { userId, branchId, weekday, startTime: start, endTime: end },
      },
    };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return { success: false, reason: 'SCHEDULE_DUPLICATE' };
    throw err;
  }
}

async function removeSchedule(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
  const row = await staffScheduleRepo.findById(ctxParams.scheduleId, ctxTenantId);
  if (!row) return { success: false, reason: 'SCHEDULE_NOT_FOUND' };
  if (!hasBranchAccess(row.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  await staffScheduleRepo.remove(row.schedule_id, ctxTenantId);
  return { success: true, data: { scheduleId: row.schedule_id, removed: true } };
}

async function listTimeOff(ctx) {
  const rows = await staffTimeOffRepo.listByTenant(ctx.ctxTenantId, ctx.ctxQuery);
  return { success: true, data: rows };
}

async function createTimeOff(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxBody } = ctx;
  const { userId, branchId, startsAt, endsAt, reason } = ctxBody;
  if (new Date(endsAt) <= new Date(startsAt)) return { success: false, reason: 'TIME_OFF_INVALID_SPAN' };

  const staff = await assertStaffInTenant(userId, ctxTenantId);
  if (!staff.ok) return { success: false, reason: staff.reason };
  if (branchId) {
    const branch = await assertBranch(branchId, ctxTenantId, ctxUserBranches);
    if (!branch.ok) return { success: false, reason: branch.reason };
  }

  const timeOffId = await staffTimeOffRepo.create({
    tenantId: ctxTenantId,
    userId,
    branchId: branchId ?? null,
    startsAt,
    endsAt,
    reason: reason || null,
  });
  return {
    success: true,
    data: await staffTimeOffRepo.findById(timeOffId, ctxTenantId),
    audit: {
      action: AUDIT_ACTION.STAFF_TIME_OFF_CREATED,
      targetType: 'staff_time_off',
      targetId: timeOffId,
      changes: { userId, branchId: branchId ?? null, startsAt, endsAt },
    },
  };
}

async function cancelTimeOff(ctx) {
  const { ctxTenantId, ctxParams } = ctx;
  const row = await staffTimeOffRepo.findById(ctxParams.timeOffId, ctxTenantId);
  if (!row) return { success: false, reason: 'TIME_OFF_NOT_FOUND' };
  const cancelled = await staffTimeOffRepo.cancel(row.time_off_id, ctxTenantId);
  if (!cancelled) return { success: false, reason: 'TIME_OFF_NOT_FOUND' };
  return { success: true, data: { timeOffId: row.time_off_id, cancelled: true } };
}

module.exports = {
  listStaffServices,
  assignStaffService,
  updateStaffService,
  removeStaffService,
  listSchedules,
  createSchedule,
  removeSchedule,
  listTimeOff,
  createTimeOff,
  cancelTimeOff,
};
