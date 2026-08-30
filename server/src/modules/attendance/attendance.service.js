'use strict';

const db          = require('../../config/database');
const qrTokenRepo = require('../../repositories/qrToken.repository');
const shiftRepo   = require('../../repositories/shift.repository');
const { hashToken } = require('../../utils/crypto');
const { resolveScanAction, SCAN_ACTION } = require('../../utils/shiftToggle');
const {
  ID_CARD_STATUS,
  USER_STATUS,
  SHIFT_STATUS,
  AUDIT_ACTION,
  LIMITS,
} = require('../../config/constants');

// Same wording for unknown, rotated, deactivated and cross-branch scans so a
// reader at the door cannot tell which of those happened.
const GENERIC_SCAN_REJECTED = 'Scan rejected';

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

function isUsableBadge(badge) {
  return Boolean(
    badge
    && badge.is_active
    && badge.card_status === ID_CARD_STATUS.ACTIVE
    && badge.staff_status === USER_STATUS.ACTIVE,
  );
}

async function scan(ctx) {
  const { ctxDevice, ctxTenantId, ctxBody } = ctx;
  const rawToken = ctxBody?.token;

  const badge = rawToken
    ? await qrTokenRepo.findActiveByTokenHash(hashToken(rawToken))
    : null;

  if (!isUsableBadge(badge) || badge.tenant_id !== ctxTenantId) {
    return {
      success: false,
      reason:  'SCAN_REJECTED',
      audit: {
        action:        AUDIT_ACTION.ATTENDANCE_SCAN_REJECTED,
        targetType:    'qr_token',
        targetId:      badge?.qr_token_id ?? null,
        status:        'failure',
        failureReason: 'invalid_or_inactive_token',
        tenantId:      ctxTenantId,
        branchId:      ctxDevice.branchId,
        changes:       { deviceId: ctxDevice.deviceId },
      },
    };
  }

  if (badge.card_branch_id !== ctxDevice.branchId) {
    return {
      success: false,
      reason:  'SCAN_REJECTED',
      audit: {
        action:        AUDIT_ACTION.ATTENDANCE_SCAN_REJECTED,
        targetType:    'staff_id_card',
        targetId:      badge.card_id,
        status:        'failure',
        failureReason: 'cross_branch',
        tenantId:      ctxTenantId,
        branchId:      ctxDevice.branchId,
        changes:       { deviceId: ctxDevice.deviceId, cardBranchId: badge.card_branch_id },
      },
    };
  }

  const outcome = await db.withTransaction(async (conn) => {
    const openShift = await shiftRepo.findOpenByUser(badge.user_id, ctxTenantId, conn);
    const decision  = resolveScanAction(openShift, {
      debounceSeconds: LIMITS.ATTENDANCE_SCAN_DEBOUNCE_SECONDS,
    });

    if (decision.action === SCAN_ACTION.DEBOUNCE) {
      return { action: SCAN_ACTION.DEBOUNCE, shiftId: openShift.shift_id };
    }

    if (decision.action === SCAN_ACTION.CLOCK_IN) {
      const shiftId = await shiftRepo.clockIn({
        tenantId: ctxTenantId,
        branchId: ctxDevice.branchId,
        userId:   badge.user_id,
        cardId:   badge.card_id,
        deviceId: ctxDevice.deviceId,
      }, conn);
      return { action: SCAN_ACTION.CLOCK_IN, shiftId };
    }

    await shiftRepo.clockOut(openShift.shift_id, ctxTenantId, {
      deviceId: ctxDevice.deviceId,
      status:   SHIFT_STATUS.CLOSED,
    }, conn);
    return { action: SCAN_ACTION.CLOCK_OUT, shiftId: openShift.shift_id };
  });

  const shift = await shiftRepo.findById(outcome.shiftId, ctxTenantId);

  if (outcome.action === SCAN_ACTION.DEBOUNCE) {
    return {
      success: true,
      data: {
        action:    'ignored',
        reason:    'duplicate_scan',
        staffName: badge.staff_name,
        shift,
      },
    };
  }

  return {
    success: true,
    data: {
      action:    outcome.action,
      staffName: badge.staff_name,
      cardNumber: badge.card_number,
      shift,
    },
    audit: {
      action:     outcome.action === SCAN_ACTION.CLOCK_IN
        ? AUDIT_ACTION.ATTENDANCE_CLOCK_IN
        : AUDIT_ACTION.ATTENDANCE_CLOCK_OUT,
      targetType: 'staff_shift',
      targetId:   outcome.shiftId,
      tenantId:   ctxTenantId,
      branchId:   ctxDevice.branchId,
      changes:    { userId: badge.user_id, deviceId: ctxDevice.deviceId, action: outcome.action },
    },
  };
}

async function listShifts(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const { branchId, userId, status, from, to, page, limit } = ctxQuery;

  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) {
    return { success: false, reason: 'BRANCH_FORBIDDEN' };
  }

  const { rows, total } = await shiftRepo.findByTenant(ctxTenantId, {
    branchId, userId, status, from, to, page, limit,
  });

  const visible = ctxUserBranches === null
    ? rows
    : rows.filter((row) => ctxUserBranches.includes(row.branch_id));

  return { success: true, data: visible, meta: { total, page, limit } };
}

async function getShift(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;

  const shift = await shiftRepo.findById(ctxParams.shiftId, ctxTenantId);
  if (!shift) return { success: false, reason: 'SHIFT_NOT_FOUND' };
  if (!hasBranchAccess(shift.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'SHIFT_NOT_FOUND' };
  }

  return { success: true, data: shift };
}

async function editShift(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  const { clockInAt, clockOutAt, editReason } = ctxBody;

  const shift = await shiftRepo.findById(ctxParams.shiftId, ctxTenantId);
  if (!shift) return { success: false, reason: 'SHIFT_NOT_FOUND' };
  if (!hasBranchAccess(shift.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'SHIFT_NOT_FOUND' };
  }

  const nextIn  = clockInAt  ? new Date(clockInAt)  : new Date(shift.clock_in_at);
  const nextOut = clockOutAt !== undefined
    ? (clockOutAt ? new Date(clockOutAt) : null)
    : (shift.clock_out_at ? new Date(shift.clock_out_at) : null);

  if (nextOut && nextOut <= nextIn) {
    return { success: false, reason: 'INVALID_SHIFT_BOUNDS' };
  }

  await shiftRepo.applyEdit(ctxParams.shiftId, ctxTenantId, {
    clockInAt:  clockInAt  ?? undefined,
    clockOutAt: clockOutAt ?? undefined,
    editedBy:   ctxUserId,
    editReason,
  });

  const updated = await shiftRepo.findById(ctxParams.shiftId, ctxTenantId);

  return {
    success: true,
    data: updated,
    audit: {
      action:     AUDIT_ACTION.ATTENDANCE_SHIFT_EDITED,
      targetType: 'staff_shift',
      targetId:   ctxParams.shiftId,
      tenantId:   ctxTenantId,
      branchId:   shift.branch_id,
      changes:    { clockInAt: clockInAt ?? null, clockOutAt: clockOutAt ?? null, editReason },
    },
  };
}

module.exports = {
  scan,
  listShifts,
  getShift,
  editShift,
  GENERIC_SCAN_REJECTED,
};
