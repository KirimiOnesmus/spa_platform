'use strict';

const branchRepo = require('../../repositories/branch.repository');

/**
 * List active branches within the acting tenant, filtered down to the
 * branches the acting user is scoped to (req.userBranches, resolved by
 * the resolveBranchScope middleware — null means "all branches").
 */
async function listBranches(ctxTenantId, { page, limit, scope = 'assigned' }, userBranches) {
  const { rows, total } = await branchRepo.findByTenant(ctxTenantId, {
    activeOnly: true, page, limit,
  });

  const filtered = (scope === 'tenant' || userBranches === null)
    ? rows
    : rows.filter((b) => userBranches.includes(b.branch_id));

  return { rows: filtered, total: filtered.length };
}

/**
 * Fetch a single branch, enforcing tenant scoping to prevent cross-tenant IDOR.
 * Branch-level access (does this user's role/scope permit this branch) is
 * already enforced upstream by the requireBranchAccess middleware.
 */
async function getBranchById({ ctxTenantId, branchId }) {
  const branch = await branchRepo.findById(branchId);
  if (!branch) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  if (branch.tenant_id !== ctxTenantId) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  return { success: true, branch };
}

async function createBranch(ctxTenantId, body) {
  const branchId = await branchRepo.create({
    tenantId: ctxTenantId,
    ...body,
  });

  return { success: true, branchId, name: body.name, locationType: body.locationType };
}

const UPDATABLE_FIELD_MAP = {
  name:                    'name',
  locationType:            'location_type',
  address:                 'address',
  town:                    'town',
  phone:                   'phone',
  email:                   'email',
  description:             'description',
  imageUrl:                'image_url',
  openingHours:            'opening_hours',
  timezone:                'timezone',
  minAdvanceNoticeHours:   'min_advance_notice_hours',
  maxAdvanceBookingDays:   'max_advance_booking_days',
  cancellationWindowHours: 'cancellation_window_hours',
  isPublic:                'is_public',
};

/**
 * Update a branch's mutable fields.
 * Only an explicit allowlist of columns is ever written (mass-assignment safe).
 */
async function updateBranch(branchId, ctxTenantId, body) {
  const fields = {};
  for (const [key, col] of Object.entries(UPDATABLE_FIELD_MAP)) {
    if (body[key] !== undefined) fields[col] = body[key];
  }

  await branchRepo.update(branchId, ctxTenantId, fields);

  return { success: true, fields };
}

/**
 * Deactivate (soft-delete) a branch. Tenant scoping is enforced by the
 * repository's WHERE clause (branchId + ctxTenantId) plus the upstream
 * requireBranchAccess middleware.
 */
async function deactivateBranch(branchId, ctxTenantId) {
  await branchRepo.update(branchId, ctxTenantId, { is_active: false });
  return { success: true };
}

module.exports = {
  listBranches,
  getBranchById,
  createBranch,
  updateBranch,
  deactivateBranch,
};
