'use strict';

const authService  = require('./auth.service');
const { auditLog } = require('../../middleware/auditLogger');
const { AUDIT_ACTION } = require('../../config/constants');
const response     = require('../../utils/response');
const logger       = require('../../utils/logger');

async function login(req, res) {
  const { email, password } = req.body;
  const ipAddress = req.ip;
  const userAgent = req.headers['user-agent'];

  const result = await authService.login({ email, password, ipAddress, userAgent });

  if (!result.success) {
    auditLog({
      req,
      action:        AUDIT_ACTION.LOGIN_FAILED,
      status:        'failure',
      failureReason: result.reason,
      changes:       { email },
    });

    if (result.reason === 'ACCOUNT_LOCKED') {
      return response.error(res, {
        status:  429,
        code:    'ACCOUNT_LOCKED',
        message: 'Account temporarily locked due to too many failed attempts',
      });
    }


    return response.unauthorized(res, 'Invalid email or password');
  }

  if (result.mfaRequired) {
    return response.success(res, {
      mfaRequired:    true,
      mfaPendingToken: result.mfaPendingToken,
    });
  }

  auditLog({ req, action: AUDIT_ACTION.LOGIN, targetId: result.user.userId });

  return response.success(res, {
    accessToken:  result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt:    result.expiresAt,
    user:         result.user,
  });
}

async function verifyMfa(req, res) {
  const { mfaPendingToken, code } = req.body;
  const ipAddress = req.ip;
  const userAgent = req.headers['user-agent'];

  const result = await authService.verifyMfa({ mfaPendingToken, code, ipAddress, userAgent });

  if (!result.success) {
    return response.unauthorized(res, 'Invalid MFA code');
  }

  auditLog({ req, action: AUDIT_ACTION.LOGIN, targetId: result.user.userId });

  return response.success(res, {
    accessToken:  result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt:    result.expiresAt,
    user:         result.user,
  });
}

async function refreshToken(req, res) {
  const { refreshToken: rawToken } = req.body;

  const result = await authService.rotateRefreshToken({
    rawToken,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  if (!result.success) {
    auditLog({
      req,
      action:        AUDIT_ACTION.TOKEN_REFRESHED,
      status:        'failure',
      failureReason: result.reason,
    });

    if (result.reason === 'TOKEN_REUSED') {
      logger.warn({ ip: req.ip }, 'Refresh token reuse attempt');
      return response.unauthorized(res, 'Session invalidated — please log in again');
    }

    return response.unauthorized(res, 'Invalid or expired session');
  }

  auditLog({ req, action: AUDIT_ACTION.TOKEN_REFRESHED });

  return response.success(res, {
    accessToken:  result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt:    result.expiresAt,
  });
}

async function logout(req, res) {
  const { refreshToken: rawToken } = req.body;
  await authService.logout({ rawToken });
  auditLog({ req, action: AUDIT_ACTION.LOGOUT });
  return response.noContent(res);
}

async function logoutAll(req, res) {
  await authService.logoutAll({ userId: req.user.userId });
  auditLog({ req, action: AUDIT_ACTION.LOGOUT, changes: { scope: 'all_sessions' } });
  return response.noContent(res);
}

async function setupTotp(req, res) {
  const { qrCode } = await authService.initiateTotpSetup(
    req.user.userId,
    req.user.email,
  );
  return response.success(res, { qrCode });
}

async function confirmTotp(req, res) {
  const { code } = req.body;
  const result = await authService.confirmTotpSetup(req.user.userId, code);

  if (!result.success) {
    return response.badRequest(res, 'Invalid TOTP code');
  }

  auditLog({ req, action: AUDIT_ACTION.MFA_ENABLED, targetId: req.user.userId });
  return response.success(res, { mfaEnabled: true });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const result = await authService.changePassword({
    userId:          req.user.userId,
    currentPassword,
    newPassword,
  });

  if (!result.success) {
    return response.badRequest(res, 'Current password is incorrect');
  }

  auditLog({ req, action: AUDIT_ACTION.PASSWORD_CHANGED, targetId: req.user.userId });
  return response.noContent(res);
}

async function requestPasswordReset(req, res) {
  const { email } = req.body;

  const result = await authService.requestPasswordReset({ email, ipAddress: req.ip });

  if (result.issued) {
    auditLog({
      req,
      action:   AUDIT_ACTION.PASSWORD_RESET_REQUESTED,
      targetId: result.userId,
    });
  }

  // Identical response either way — the caller must not learn whether the email exists.
  return response.accepted(res, {
    message: 'If that email exists, a reset link has been sent',
  });
}

async function resetPassword(req, res) {
  const { token, newPassword } = req.body;

  const result = await authService.resetPassword({ token, newPassword });

  if (!result.success) {
    auditLog({
      req,
      action:        AUDIT_ACTION.PASSWORD_RESET,
      status:        'failure',
      failureReason: result.reason,
    });
    return response.badRequest(res, 'This reset link is invalid or has expired');
  }

  auditLog({ req, action: AUDIT_ACTION.PASSWORD_RESET, targetId: result.userId });
  return response.noContent(res);
}

async function getMe(req, res) {
  return response.success(res, {
    userId:      req.user.userId,
    name:        req.user.name,
    email:       req.user.email,
    role:        req.user.role,
    tenantId:    req.user.tenantId,
    totpEnabled: req.user.totpEnabled,
    mustChangePassword: req.user.mustChangePassword ?? false,
  });
}

module.exports = {
  login,
  verifyMfa,
  refreshToken,
  logout,
  logoutAll,
  setupTotp,
  confirmTotp,
  changePassword,
  requestPasswordReset,
  resetPassword,
  getMe,
};
