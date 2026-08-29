'use strict';

const { forbidden }  = require('../utils/response');
const { ROLES }      = require('../config/constants');
const logger         = require('../utils/logger');


function authorize(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    if (!req.user) {
      return forbidden(res, 'Access denied');
    }

    if (!roles.includes(req.user.role)) {
      logger.warn(
        {
          userId:       req.user.userId,
          role:         req.user.role,
          requiredRoles: roles,
          path:         req.path,
          method:       req.method,
        },
        'Authorization denied — insufficient role',
      );
      return forbidden(res, 'Insufficient permissions');
    }

    next();
  };
}


const systemAdminOnly = authorize(ROLES.SYSTEM_ADMIN);


const ownerAndAbove = authorize([ROLES.SYSTEM_ADMIN, ROLES.OWNER]);


const managerAndAbove = authorize([
  ROLES.SYSTEM_ADMIN,
  ROLES.OWNER,
  ROLES.MANAGER,
]);


const tenantStaff = authorize([
  ROLES.SYSTEM_ADMIN,
  ROLES.OWNER,
  ROLES.MANAGER,
  ROLES.DISPATCH_OFFICER,
  ROLES.STAFF,
]);


const dispatchAndAbove = authorize([
  ROLES.SYSTEM_ADMIN,
  ROLES.OWNER,
  ROLES.MANAGER,
  ROLES.DISPATCH_OFFICER,
]);


function isSelfOrAdmin(resourceUserId, req) {
  return (
    req.user.userId   === resourceUserId ||
    req.user.role     === ROLES.SYSTEM_ADMIN ||
    req.user.role     === ROLES.OWNER
  );
}


function isTenantOwner(targetTenantId, req) {
  if (req.user.role === ROLES.SYSTEM_ADMIN) return true;
  return (
    req.user.role     === ROLES.OWNER &&
    req.user.tenantId === targetTenantId
  );
}

module.exports = {
  authorize,
  systemAdminOnly,
  ownerAndAbove,
  managerAndAbove,
  tenantStaff,
  dispatchAndAbove,
  isSelfOrAdmin,
  isTenantOwner,
};
