'use strict';

const qrcode      = require('qrcode');
const db          = require('../../config/database');
const cardRepo    = require('../../repositories/staffIdCard.repository');
const qrTokenRepo = require('../../repositories/qrToken.repository');
const { generateToken, hashToken } = require('../../utils/crypto');
const { generateCardNumber } = require('../../utils/cardNumber');
const { enqueueCardImage }   = require('../../utils/cardImageQueue');
const { ROLES, LIMITS, ID_CARD_STATUS, AUDIT_ACTION } = require('../../config/constants');
const tenantRepo = require('../../repositories/tenant.repository');

const CARD_NUMBER_MAX_ATTEMPTS = 5;

async function allocateCardNumber(tenantId, connection) {
  for (let attempt = 0; attempt < CARD_NUMBER_MAX_ATTEMPTS; attempt += 1) {
    const candidate = generateCardNumber();
    if (!(await cardRepo.cardNumberExists(tenantId, candidate, connection))) {
      return candidate;
    }
  }
  return null;
}

async function renderQrCode(rawToken) {
  return qrcode.toDataURL(rawToken, { errorCorrectionLevel: 'M', width: 320 });
}

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

// Resolves the staff member and confirms the caller may act on them. Returns a
// failure reason rather than throwing, matching the module convention.
async function loadStaffMember({ ctxTenantId, ctxUserBranches, ctxRole, userId }) {
  const staff = await db.queryOne(
    `SELECT u.user_id, u.tenant_id, u.name, u.role, u.status, u.job_title, u.photo_url, u.created_at
       FROM users u
      WHERE u.user_id = ? AND u.tenant_id = ?`,
    [userId, ctxTenantId],
  );

  if (!staff) return { ok: false, reason: 'STAFF_NOT_FOUND' };
  if (staff.role === ROLES.SYSTEM_ADMIN) return { ok: false, reason: 'STAFF_NOT_FOUND' };

  const assignments = await db.query(
    `SELECT branch_id FROM user_branch_assignments WHERE user_id = ? AND tenant_id = ?`,
    [userId, ctxTenantId],
  );
  const branchIds = assignments.map((row) => row.branch_id);

  // A manager scoped to branch A must not be able to issue or read a card for
  // branch B's staff. Owners and admins carry an unrestricted scope.
  if (![ROLES.OWNER, ROLES.SYSTEM_ADMIN].includes(ctxRole) && ctxUserBranches !== null) {
    const overlaps = branchIds.some((branchId) => ctxUserBranches.includes(branchId));
    if (!overlaps) return { ok: false, reason: 'STAFF_NOT_FOUND' };
  }

  return { ok: true, staff, branchIds };
}

async function brandingFor(tenantId, staff, branchId) {
  const tenant = await tenantRepo.findById(tenantId);
  const branch = branchId
    ? await db.queryOne('SELECT name FROM branches WHERE branch_id = ?', [branchId])
    : null;
  return {
    tenantName: tenant?.name ?? '',
    logoPath: tenant?.logo_path ?? null,
    primaryColor: tenant?.primary_color || '#4c1d95',
    secondaryColor: tenant?.secondary_color || '#c9a227',
    jobTitle: staff.job_title || (
      staff.role === 'manager' ? 'Manager'
        : staff.role === 'dispatch_officer' ? 'Dispatch officer'
          : 'Staff'
    ),
    photoUrl: staff.photo_url || null,
    joinedAt: staff.created_at,
    branchName: branch?.name ?? null,
  };
}

async function issueCard(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  const { userId } = ctxParams;
  const { branchId } = ctxBody ?? {};

  const resolved = await loadStaffMember({ ctxTenantId, ctxUserBranches, ctxRole: ctx.ctxRole, userId });
  if (!resolved.ok) return { success: false, reason: resolved.reason };

  if (resolved.staff.status !== 'active') {
    return { success: false, reason: 'STAFF_INACTIVE' };
  }

  // Default the card's home branch to the staff member's assignment when the
  // caller does not specify one.
  const homeBranchId = branchId ?? resolved.branchIds[0] ?? null;

  if (homeBranchId && !hasBranchAccess(homeBranchId, ctxUserBranches)) {
    return { success: false, reason: 'BRANCH_FORBIDDEN' };
  }
  if (homeBranchId && !resolved.branchIds.includes(homeBranchId)) {
    return { success: false, reason: 'BRANCH_NOT_ASSIGNED' };
  }

  const rawToken = generateToken(LIMITS.TOKEN_BYTES);

  const outcome = await db.withTransaction(async (conn) => {
    const existing = await cardRepo.findActiveByUser(userId, ctxTenantId, conn);
    if (existing) {
      return { conflict: true, cardId: existing.card_id };
    }

    const cardNumber = await allocateCardNumber(ctxTenantId, conn);
    if (!cardNumber) return { exhausted: true };

    const cardId = await cardRepo.create(
      { tenantId: ctxTenantId, userId, branchId: homeBranchId, cardNumber, issuedBy: ctxUserId },
      conn,
    );

    await qrTokenRepo.create(
      { tenantId: ctxTenantId, cardId, tokenHash: hashToken(rawToken), version: 1, issuedBy: ctxUserId },
      conn,
    );

    return { cardId, cardNumber };
  });

  if (outcome.conflict) {
    return { success: false, reason: 'CARD_ALREADY_ACTIVE', params: { cardId: outcome.cardId } };
  }
  if (outcome.exhausted) {
    return { success: false, reason: 'CARD_NUMBER_ALLOCATION_FAILED' };
  }

  const qrCode = await renderQrCode(rawToken);
  const branding = await brandingFor(ctxTenantId, resolved.staff, homeBranchId);
  enqueueCardImage({
    cardId:     outcome.cardId,
    tenantId:   ctxTenantId,
    qrDataUrl:  qrCode,
    staffName:  resolved.staff.name,
    cardNumber: outcome.cardNumber,
  });

  return {
    success: true,
    data: {
      cardId:     outcome.cardId,
      cardNumber: outcome.cardNumber,
      userId,
      staffName:  resolved.staff.name,
      branchId:   homeBranchId,
      status:     ID_CARD_STATUS.ACTIVE,
      qrCode,
      qrToken:    rawToken,
      ...branding,
    },
    audit: {
      action:     AUDIT_ACTION.ID_CARD_ISSUED,
      targetType: 'staff_id_card',
      targetId:   outcome.cardId,
      changes:    { userId, branchId: homeBranchId, cardNumber: outcome.cardNumber },
    },
  };
}

async function regenerateQr(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxParams } = ctx;
  const { userId } = ctxParams;

  const resolved = await loadStaffMember({ ctxTenantId, ctxUserBranches, ctxRole: ctx.ctxRole, userId });
  if (!resolved.ok) return { success: false, reason: resolved.reason };

  const card = await cardRepo.findActiveByUser(userId, ctxTenantId);
  if (!card) return { success: false, reason: 'CARD_NOT_FOUND' };

  const rawToken = generateToken(LIMITS.TOKEN_BYTES);

  // Rotating inside a transaction guarantees the old token stops working at the
  // same instant the new one starts.
  const { version } = await db.withTransaction((conn) => qrTokenRepo.rotate(
    { tenantId: ctxTenantId, cardId: card.card_id, tokenHash: hashToken(rawToken), issuedBy: ctxUserId },
    conn,
  ));

  const qrCode = await renderQrCode(rawToken);
  const branding = await brandingFor(ctxTenantId, resolved.staff, card.branch_id);
  enqueueCardImage({
    cardId:     card.card_id,
    tenantId:   ctxTenantId,
    qrDataUrl:  qrCode,
    cardNumber: card.card_number,
  });

  return {
    success: true,
    data: {
      cardId:     card.card_id,
      cardNumber: card.card_number,
      version,
      qrCode,
      qrToken:    rawToken,
      staffName:  resolved.staff.name,
      ...branding,
    },
    audit: {
      action:     AUDIT_ACTION.ID_CARD_REGENERATED,
      targetType: 'staff_id_card',
      targetId:   card.card_id,
      changes:    { userId, version },
    },
  };
}

async function deactivateCard(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  const { userId } = ctxParams;
  const { status = ID_CARD_STATUS.INACTIVE, reason } = ctxBody ?? {};

  const resolved = await loadStaffMember({ ctxTenantId, ctxUserBranches, ctxRole: ctx.ctxRole, userId });
  if (!resolved.ok) return { success: false, reason: resolved.reason };

  const card = await cardRepo.findActiveByUser(userId, ctxTenantId);
  if (!card) return { success: false, reason: 'CARD_NOT_FOUND' };

  await db.withTransaction(async (conn) => {
    await cardRepo.updateStatus(card.card_id, ctxTenantId, { status, reason }, conn);
    // Deactivating a card must invalidate its badge, not just hide the record.
    await qrTokenRepo.deactivateForCard(card.card_id, conn);
  });

  return {
    success: true,
    data: { cardId: card.card_id, status },
    audit: {
      action:     AUDIT_ACTION.ID_CARD_DEACTIVATED,
      targetType: 'staff_id_card',
      targetId:   card.card_id,
      changes:    { userId, status, reason: reason ?? null },
    },
  };
}

async function getCardForUser(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams } = ctx;
  const { userId } = ctxParams;

  const selfReadable = ctxRole === ROLES.STAFF || ctxRole === ROLES.DISPATCH_OFFICER;
  if (selfReadable && userId !== ctxUserId) {
    return { success: false, reason: 'STAFF_NOT_FOUND' };
  }

  if (!selfReadable) {
    const resolved = await loadStaffMember({ ctxTenantId, ctxUserBranches, ctxRole: ctx.ctxRole, userId });
    if (!resolved.ok) return { success: false, reason: resolved.reason };
  }

  const cards = await cardRepo.findByUser(userId, ctxTenantId);
  const staff = await db.queryOne(
    `SELECT user_id, name, role, job_title, photo_url, created_at
       FROM users WHERE user_id = ? AND tenant_id = ?`,
    [userId, ctxTenantId],
  );
  const branding = staff
    ? await brandingFor(ctxTenantId, staff, cards[0]?.branch_id)
    : {};
  return {
    success: true,
    data: cards.map((card) => ({
      ...card,
      staffName: staff?.name ?? card.staff_name,
      ...branding,
    })),
  };
}

async function listCards(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const { branchId, status, userId, page, limit } = ctxQuery;

  // An out-of-scope branch filter yields nothing rather than silently widening.
  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) {
    return { success: false, reason: 'BRANCH_FORBIDDEN' };
  }

  const { rows, total } = await cardRepo.findByTenant(ctxTenantId, { branchId, status, userId, page, limit });

  const visible = ctxUserBranches === null
    ? rows
    : rows.filter((row) => row.branch_id === null || ctxUserBranches.includes(row.branch_id));

  return { success: true, data: visible, meta: { total, page, limit } };
}

module.exports = {
  issueCard,
  regenerateQr,
  deactivateCard,
  getCardForUser,
  listCards,
  generateCardNumber,
};
