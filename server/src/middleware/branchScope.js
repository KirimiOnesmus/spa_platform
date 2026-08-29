'use strict';

const db           = require('../config/database');
const { forbidden } = require('../utils/response');
const { ROLES }    = require('../config/constants');
const logger       = require('../utils/logger');


async function resolveBranchScope(req, res, next) {
  try {
    const { userId, role, tenantId } = req.user;

    
    if (role === ROLES.SYSTEM_ADMIN) {
      req.userBranches = null; 
      return next();
    }

    
    if (role === ROLES.OWNER) {
      const branches = await db.query(
        `SELECT branch_id FROM branches
          WHERE tenant_id = ? AND is_active = TRUE`,
        [tenantId],
      );
      req.userBranches = branches.map((b) => b.branch_id);
      return next();
    }

    
    const assignments = await db.query(
      `SELECT uba.branch_id
         FROM user_branch_assignments uba
         JOIN branches b ON b.branch_id = uba.branch_id
        WHERE uba.user_id   = ?
          AND uba.tenant_id = ?
          AND b.is_active   = TRUE`,
      [userId, tenantId],
    );

    req.userBranches = assignments.map((a) => a.branch_id);

    if (req.userBranches.length === 0) {
      logger.warn({ userId, role }, 'User has no active branch assignments');
    }

    next();
  } catch (err) {
    logger.error({ err }, 'Branch scope middleware error');
    return forbidden(res, 'Branch scope resolution failed');
  }
}


function assertBranchAccess(branchId, req) {
 
  if (req.userBranches === null) return true;
  return req.userBranches.includes(branchId);
}

function requireBranchAccess(req, res, next) {
  const { branchId } = req.params;

  if (!branchId) {
    return forbidden(res, 'Branch ID required');
  }

  if (!assertBranchAccess(branchId, req)) {
    logger.warn(
      {
        userId:         req.user.userId,
        role:           req.user.role,
        requestedBranch: branchId,
        allowedBranches: req.userBranches,
      },
      'Branch access denied',
    );
    return forbidden(res, 'Access to this branch is not permitted');
  }

  next();
}

module.exports = {
  resolveBranchScope,
  assertBranchAccess,
  requireBranchAccess,
};
