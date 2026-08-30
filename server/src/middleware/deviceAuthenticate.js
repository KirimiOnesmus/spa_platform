'use strict';

const deviceRepo = require('../repositories/attendanceDevice.repository');
const { hashToken, safeCompare }  = require('../utils/crypto');
const { unauthorized, forbidden } = require('../utils/response');
const { ATTENDANCE_DEVICE_STATUS, TENANT_STATUS } = require('../config/constants');
const logger = require('../utils/logger');

function readCredentials(req) {
  const deviceKey    = req.headers['x-device-key'];
  const deviceSecret = req.headers['x-device-secret'];

  if (typeof deviceKey !== 'string' || typeof deviceSecret !== 'string') return null;
  if (!deviceKey.trim() || !deviceSecret.trim()) return null;

  return { deviceKey: deviceKey.trim(), deviceSecret: deviceSecret.trim() };
}

// Authenticates a badge scanner rather than a user. Establishes both tenant and
// branch context from the device record, so a scanner can only ever act on the
// branch it was provisioned for — the client cannot supply either value.
async function deviceAuthenticate(req, res, next) {
  try {
    const credentials = readCredentials(req);

    if (!credentials) {
      return unauthorized(res, 'Device credentials required');
    }

    const device = await deviceRepo.findByKeyForAuth(credentials.deviceKey);

    // One message for unknown key, wrong secret and revoked device: a scanner at
    // the door should learn nothing about which devices exist.
    const secretValid = device
      ? safeCompare(hashToken(credentials.deviceSecret), device.device_secret_hash)
      : false;

    if (!device || !secretValid || device.status !== ATTENDANCE_DEVICE_STATUS.ACTIVE) {
      logger.warn(
        { deviceKey: credentials.deviceKey, ip: req.ip },
        'Attendance device authentication failed',
      );
      return unauthorized(res, 'Invalid device credentials');
    }

    if (device.tenant_status === TENANT_STATUS.SUSPENDED || device.tenant_status === TENANT_STATUS.CLOSED) {
      return forbidden(res, 'Tenant is not active');
    }

    if (!device.branch_active) {
      return forbidden(res, 'Branch is not active');
    }

    req.device = {
      deviceId: device.device_id,
      tenantId: device.tenant_id,
      branchId: device.branch_id,
      name:     device.name,
    };

    // Mirrors the shape produced by requireTenantContext so services downstream
    // read tenant context the same way regardless of caller type.
    req.tenant = { tenantId: device.tenant_id, status: device.tenant_status };

    deviceRepo.touchLastSeen(device.device_id)
      .catch((err) => logger.debug({ err }, 'Failed to update device last_seen_at'));

    return next();
  } catch (err) {
    logger.error({ err }, 'Device authentication middleware error');
    return unauthorized(res, 'Authentication failed');
  }
}

module.exports = { deviceAuthenticate };
