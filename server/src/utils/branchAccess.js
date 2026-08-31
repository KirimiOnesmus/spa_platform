'use strict';

function hasBranchAccess(branchId, userBranches) {
  if (!branchId) return false;
  return userBranches === null || userBranches.includes(branchId);
}

function resolveScopedBranchIds(requestedBranchId, userBranches) {
  if (requestedBranchId) {
    if (!hasBranchAccess(requestedBranchId, userBranches)) return [];
    return [requestedBranchId];
  }
  if (userBranches === null) return null;
  return userBranches;
}

function applyInFilter(conditions, params, column, ids) {
  if (ids === null || ids === undefined) return;
  if (!ids.length) {
    conditions.push('1 = 0');
    return;
  }
  conditions.push(`${column} IN (${ids.map(() => '?').join(',')})`);
  params.push(...ids);
}

function assertBranchIdsInScope(branchIds, userBranches) {
  if (userBranches === null) return true;
  return (branchIds || []).every((id) => userBranches.includes(id));
}

module.exports = {
  hasBranchAccess,
  resolveScopedBranchIds,
  applyInFilter,
  assertBranchIdsInScope,
};
