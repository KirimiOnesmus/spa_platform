'use strict';

const crypto     = require('crypto');
const qrcode     = require('qrcode');
const db         = require('../../config/database');
const deviceRepo = require('../../repositories/attendanceDevice.repository');
const { hashToken } = require('../../utils/crypto');
const { ATTENDANCE_DEVICE_STATUS, AUDIT_ACTION } = require('../../config/constants');
const env        = require('../../config/env');

function deviceKey() {
  return `dev_${crypto.randomBytes(18).toString('hex')}`;
}

function deviceSecret() {
  return `dsk_${crypto.randomBytes(32).toString('hex')}`;
}

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function provisionDevice(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxBody } = ctx;
  const { branchId, name } = ctxBody;

  if (!hasBranchAccess(branchId, ctxUserBranches)) {
    return { success: false, reason: 'BRANCH_FORBIDDEN' };
  }

  const branch = await db.queryOne(
    'SELECT branch_id, is_active FROM branches WHERE branch_id = ? AND tenant_id = ?',
    [branchId, ctxTenantId],
  );

  if (!branch) return { success: false, reason: 'BRANCH_NOT_FOUND' };
  if (!branch.is_active) return { success: false, reason: 'BRANCH_INACTIVE' };

  const key    = deviceKey();
  const secret = deviceSecret();

  const deviceId = await deviceRepo.create({
    tenantId:      ctxTenantId,
    branchId,
    name,
    deviceKey:     key,
    secretHash:    hashToken(secret),
    provisionedBy: ctxUserId,
  });

  const pairing = {
    v: 1,
    k: key,
    s: secret,
  };

  let pairingQr = null;
  try {
    pairingQr = await qrcode.toDataURL(JSON.stringify(pairing), { margin: 1, width: 320 });
  } catch {
    pairingQr = null;
  }

  const kioskPath = '/device';
  const portalBase = env.app.portalBaseUrl || '';

  return {
    success: true,
    data: {
      deviceId,
      branchId,
      name,
      status:    ATTENDANCE_DEVICE_STATUS.ACTIVE,
      deviceKey: key,
      deviceSecret: secret,
      pairing,
      pairingQr,
      kioskPath,
      kioskUrl: portalBase ? `${portalBase}${kioskPath}` : kioskPath,
    },
    audit: {
      action:     AUDIT_ACTION.ATTENDANCE_DEVICE_PROVISIONED,
      targetType: 'attendance_device',
      targetId:   deviceId,
      changes:    { branchId, name },
    },
  };
}

async function listDevices(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const { branchId, status, page, limit } = ctxQuery;

  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) {
    return { success: false, reason: 'BRANCH_FORBIDDEN' };
  }

  const { rows, total } = await deviceRepo.findByTenant(ctxTenantId, { branchId, status, page, limit });

  const visible = ctxUserBranches === null
    ? rows
    : rows.filter((row) => ctxUserBranches.includes(row.branch_id));

  return { success: true, data: visible, meta: { total, page, limit } };
}

async function getDevice(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;

  const device = await deviceRepo.findById(ctxParams.deviceId, ctxTenantId);
  if (!device) return { success: false, reason: 'DEVICE_NOT_FOUND' };
  if (!hasBranchAccess(device.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'DEVICE_NOT_FOUND' };
  }

  return { success: true, data: device };
}

async function revokeDevice(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxParams } = ctx;

  const device = await deviceRepo.findById(ctxParams.deviceId, ctxTenantId);
  if (!device) return { success: false, reason: 'DEVICE_NOT_FOUND' };
  if (!hasBranchAccess(device.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'DEVICE_NOT_FOUND' };
  }

  const revoked = await deviceRepo.revoke(ctxParams.deviceId, ctxTenantId, ctxUserId);
  if (!revoked) return { success: false, reason: 'DEVICE_ALREADY_REVOKED' };

  return {
    success: true,
    data: { deviceId: ctxParams.deviceId, status: ATTENDANCE_DEVICE_STATUS.REVOKED },
    audit: {
      action:     AUDIT_ACTION.ATTENDANCE_DEVICE_REVOKED,
      targetType: 'attendance_device',
      targetId:   ctxParams.deviceId,
      changes:    { status: ATTENDANCE_DEVICE_STATUS.REVOKED },
    },
  };
}

module.exports = {
  provisionDevice,
  listDevices,
  getDevice,
  revokeDevice,
};
