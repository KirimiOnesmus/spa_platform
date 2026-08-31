'use strict';

const { verifyAccessToken }      = require('../utils/token');
const { unauthorized }           = require('../utils/response');
const { ROLES, MFA_REQUIRED_ROLES } = require('../config/constants');
const db                         = require('../config/database');
const logger                     = require('../utils/logger');



async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return unauthorized(res, 'Authentication required');
    }

    const token   = authHeader.slice(7).trim();
    const decoded = verifyAccessToken(token);

    if (!decoded) {
      return unauthorized(res, 'Invalid or expired token');
    }


    const user = await db.queryOne(
      `SELECT
         user_id,
         tenant_id,
         role,
         name,
         email,
         phone,
         job_title,
         photo_url,
         status,
         totp_enabled,
         failed_login_attempts,
         locked_until,
         must_change_password
       FROM users
       WHERE user_id = ?
         AND status  = 'active'`,
      [decoded.sub],
    );

    if (!user) {
      return unauthorized(res, 'Account not found or inactive');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return unauthorized(res, 'Account temporarily locked');
    }

    if (
      MFA_REQUIRED_ROLES.includes(user.role) &&
      user.totp_enabled &&
      !decoded.mfaVerified
    ) {
      return unauthorized(res, 'MFA verification required');
    }

    req.user = {
      userId:      user.user_id,
      tenantId:    user.tenant_id,
      role:        user.role,
      name:        user.name,
      email:       user.email,
      phone:       user.phone,
      jobTitle:    user.job_title,
      photoUrl:    user.photo_url,
      totpEnabled: !!user.totp_enabled,
      status:      user.status,
      mustChangePassword: !!user.must_change_password,
      mfaVerified: decoded.mfaVerified === true,
    };

    req.user.requestId = req.id;

    logger.debug(
      { userId: req.user.userId, role: req.user.role, path: req.path },
      'Request authenticated',
    );

    next();
  } catch (err) {
    logger.error({ err }, 'Authentication middleware error');
    return unauthorized(res, 'Authentication failed');
  }
}


async function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }
  return authenticate(req, res, next);
}

module.exports = { authenticate, optionalAuthenticate };
