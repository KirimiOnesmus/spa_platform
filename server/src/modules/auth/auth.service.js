'use strict';

const db                  = require('../../config/database');
const { hashPassword, verifyPassword, needsRehash } = require('../../utils/password');
const { issueAccessToken, generateRefreshToken, refreshTokenExpiresAt } = require('../../utils/token');
const { hashToken, generateId, generateToken }   = require('../../utils/crypto');
const { generateTotpSecret, generateQrCode, verifyTotp, encryptTotpSecret } = require('../../utils/totp');
const { ROLES, MFA_REQUIRED_ROLES, LIMITS }      = require('../../config/constants');
const { getMaxLoginAttempts } = require('../../utils/platformPolicy');
const { queueNotification }   = require('../../utils/notificationService');
const { TEMPLATE_KEYS, CHANNELS, RECIPIENT_TYPES } = require('../../config/notifications');
const env                 = require('../../config/env');
const logger              = require('../../utils/logger');
const tenantRepo          = require('../../repositories/tenant.repository');

async function resolveTenantName(tenantId) {
  if (!tenantId) return null;
  const tenant = await tenantRepo.findById(tenantId);
  return tenant?.name ?? null;
}


async function login({ email, password, ipAddress, userAgent }) {
  const user = await db.queryOne(
    `SELECT
       user_id, tenant_id, role, name, email,
       password_hash, status, totp_enabled, totp_secret,
       failed_login_attempts, locked_until, must_change_password
     FROM users
     WHERE email = ?`,
    [email],
  );


  const dummyHash = '$argon2id$v=19$m=65536,t=3,p=4$dummy$dummy';
  const candidateHash = user?.password_hash ?? dummyHash;
  const passwordValid = await verifyPassword(candidateHash, password);

  if (!user) {
    return { success: false, reason: 'INVALID_CREDENTIALS' };
  }

  if (user.status !== 'active') {
    return {
      success: false,
      reason: 'ACCOUNT_INACTIVE',
      actor: { userId: user.user_id, role: user.role, tenantId: user.tenant_id },
    };
  }


  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return {
      success: false,
      reason: 'ACCOUNT_LOCKED',
      lockedUntil: user.locked_until,
      actor: { userId: user.user_id, role: user.role, tenantId: user.tenant_id },
    };
  }


  if (!passwordValid) {
    await handleFailedLogin(user.user_id, user.failed_login_attempts);
    return {
      success: false,
      reason: 'INVALID_CREDENTIALS',
      actor: { userId: user.user_id, role: user.role, tenantId: user.tenant_id },
    };
  }

  await db.query(
    `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW()
      WHERE user_id = ?`,
    [user.user_id],
  );


  if (needsRehash(user.password_hash)) {
    const newHash = await hashPassword(password);
    await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newHash, user.user_id]);
    logger.info({ userId: user.user_id }, 'Password rehashed with updated parameters');
  }


  if (MFA_REQUIRED_ROLES.includes(user.role) && user.totp_enabled) {
    const mfaPendingToken = generateToken(16);
    
    await db.query(
      `INSERT INTO mfa_pending_tokens (token_id, token_hash, user_id, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))
       ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at`,
      [generateId(), hashToken(mfaPendingToken), user.user_id],
    );

    return {
      success:        true,
      mfaRequired:    true,
      mfaPendingToken,
      userId:         user.user_id,
    };
  }


  return issueSession(user, { ipAddress, userAgent, mfaVerified: false });
}



async function verifyMfa({ mfaPendingToken, code, ipAddress, userAgent }) {
  const tokenHash = hashToken(mfaPendingToken);

  const pending = await db.queryOne(
    `SELECT
       mpt.token_id,
       mpt.user_id,
       mpt.expires_at,
       u.tenant_id,
       u.role,
       u.name,
       u.email,
       u.totp_secret,
       u.totp_enabled,
       u.status, u.must_change_password
     FROM mfa_pending_tokens mpt
     JOIN users u ON u.user_id = mpt.user_id
     WHERE mpt.token_hash = ?`,
    [tokenHash],
  );

  if (!pending || pending.status !== 'active') {
    return { success: false, reason: 'INVALID_MFA_PENDING_TOKEN' };
  }

  if (new Date(pending.expires_at) <= new Date()) {
    await db.query('DELETE FROM mfa_pending_tokens WHERE token_id = ?', [pending.token_id]);
    return { success: false, reason: 'MFA_PENDING_TOKEN_EXPIRED' };
  }

  if (!pending.totp_enabled || !pending.totp_secret) {
    return { success: false, reason: 'MFA_NOT_CONFIGURED' };
  }

  const valid = verifyTotp(pending.totp_secret, code);
  if (!valid) {
    return { success: false, reason: 'INVALID_CODE' };
  }

  // Consume the one-time challenge before issuing the authenticated session.
  await db.query('DELETE FROM mfa_pending_tokens WHERE token_id = ?', [pending.token_id]);

  return issueSession(pending, { ipAddress, userAgent, mfaVerified: true });
}

async function issueSession(user, { ipAddress, userAgent, mfaVerified }) {
  const { rawToken, tokenHash } = generateRefreshToken();
  const familyId  = generateId();
  const expiresAt = refreshTokenExpiresAt();

  await db.query(
    `INSERT INTO refresh_tokens
       (token_id, user_id, tenant_id, token_hash, family_id, ip_address, user_agent, expires_at, mfa_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId(),
      user.user_id,
      user.tenant_id ?? null,
      tokenHash,
      familyId,
      ipAddress   ?? null,
      userAgent?.slice(0, 500) ?? null,
      expiresAt,
      mfaVerified ? 1 : 0,
    ],
  );

  const accessToken = issueAccessToken({
    userId:      user.user_id,
    role:        user.role,
    tenantId:    user.tenant_id ?? null,
    mfaVerified,
  });

  return {
    success:      true,
    mfaRequired:  false,
    accessToken,
    refreshToken: rawToken,
    expiresAt,
    user: {
      userId:   user.user_id,
      name:     user.name,
      email:    user.email,
      role:     user.role,
      tenantId: user.tenant_id ?? null,
      tenantName: await resolveTenantName(user.tenant_id),
      totpEnabled: Boolean(user.totp_enabled),
      mustChangePassword: Boolean(user.must_change_password),
    },
  };
}


async function rotateRefreshToken({ rawToken, ipAddress, userAgent }) {
  const tokenHash = hashToken(rawToken);

  const stored = await db.queryOne(
    `SELECT rt.*, u.role, u.name, u.email, u.status, u.totp_enabled
       FROM refresh_tokens rt
       JOIN users u ON u.user_id = rt.user_id
      WHERE rt.token_hash = ?`,
    [tokenHash],
  );

  if (!stored) {
    return { success: false, reason: 'TOKEN_NOT_FOUND' };
  }


  if (stored.used_at !== null) {
    logger.warn(
      { userId: stored.user_id, familyId: stored.family_id },
      'Refresh token reuse detected — invalidating entire family',
    );
    await db.query(
      `UPDATE refresh_tokens SET is_revoked = TRUE WHERE family_id = ?`,
      [stored.family_id],
    );
    return { success: false, reason: 'TOKEN_REUSED' };
  }

  if (stored.is_revoked) {
    return { success: false, reason: 'TOKEN_REVOKED' };
  }

  if (new Date(stored.expires_at) < new Date()) {
    return { success: false, reason: 'TOKEN_EXPIRED' };
  }

  if (stored.status !== 'active') {
    return { success: false, reason: 'ACCOUNT_INACTIVE' };
  }


  await db.query(
    `UPDATE refresh_tokens SET used_at = NOW() WHERE token_id = ?`,
    [stored.token_id],
  );

  const { rawToken: newRawToken, tokenHash: newHash } = generateRefreshToken();
  const expiresAt = refreshTokenExpiresAt();

  // The MFA state belongs to the session, not the account: it is recorded when the
  // session is issued and carried across rotations unchanged.
  const sessionMfaVerified = !!stored.mfa_verified;

  await db.query(
    `INSERT INTO refresh_tokens
       (token_id, user_id, tenant_id, token_hash, family_id, ip_address, user_agent, expires_at, mfa_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId(),
      stored.user_id,
      stored.tenant_id,
      newHash,
      stored.family_id, 
      ipAddress ?? null,
      userAgent?.slice(0, 500) ?? null,
      expiresAt,
      sessionMfaVerified ? 1 : 0,
    ],
  );

  const accessToken = issueAccessToken({
    userId:      stored.user_id,
    role:        stored.role,
    tenantId:    stored.tenant_id,
    mfaVerified: sessionMfaVerified,
  });

  return {
    success:      true,
    accessToken,
    refreshToken: newRawToken,
    expiresAt,
    user: {
      userId:   stored.user_id,
      role:     stored.role,
      tenantId: stored.tenant_id ?? null,
      tenantName: await resolveTenantName(stored.tenant_id),
      name:     stored.name,
      email:    stored.email,
    },
  };
}


async function logout({ rawToken }) {
  if (!rawToken) return { success: false };
  const tokenHash = hashToken(rawToken);
  const stored = await db.queryOne(
    `SELECT rt.user_id, u.role, u.tenant_id
       FROM refresh_tokens rt
       JOIN users u ON u.user_id = rt.user_id
      WHERE rt.token_hash = ?`,
    [tokenHash],
  );
  await db.query(
    `UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = ?`,
    [tokenHash],
  );
  return {
    success: true,
    user: stored
      ? { userId: stored.user_id, role: stored.role, tenantId: stored.tenant_id }
      : null,
  };
}

async function logoutAll({ userId }) {
  await db.query(
    `UPDATE refresh_tokens SET is_revoked = TRUE
      WHERE user_id = ? AND is_revoked = FALSE`,
    [userId],
  );
}

async function handleFailedLogin(userId, currentAttempts) {
  const newAttempts = currentAttempts + 1;
  const maxAttempts = await getMaxLoginAttempts();

  if (newAttempts >= maxAttempts) {
    const lockedUntil = new Date(
      Date.now() + LIMITS.LOCKOUT_DURATION_MINUTES * 60 * 1000,
    );
    await db.query(
      `UPDATE users
          SET failed_login_attempts = ?, locked_until = ?
        WHERE user_id = ?`,
      [newAttempts, lockedUntil, userId],
    );
    logger.warn({ userId, lockedUntil }, 'Account locked after failed login attempts');
  } else {
    await db.query(
      `UPDATE users SET failed_login_attempts = ? WHERE user_id = ?`,
      [newAttempts, userId],
    );
  }
}


async function initiateTotpSetup(userId, userEmail) {
  const { secret, provisioningUri } = generateTotpSecret(userEmail);
  const qrCode = await generateQrCode(provisioningUri);

  const encryptedSecret = encryptTotpSecret(secret);
  await db.query(
    `UPDATE users SET totp_secret = ?, totp_enabled = FALSE WHERE user_id = ?`,
    [encryptedSecret, userId],
  );

  return { qrCode }; 
}

async function confirmTotpSetup(userId, code) {
  const user = await db.queryOne(
    `SELECT totp_secret FROM users WHERE user_id = ?`,
    [userId],
  );

  if (!user?.totp_secret) {
    return { success: false, reason: 'TOTP_NOT_INITIATED' };
  }

  const valid = verifyTotp(user.totp_secret, code);
  if (!valid) {
    return { success: false, reason: 'INVALID_CODE' };
  }

  await db.query(
    `UPDATE users SET totp_enabled = TRUE, totp_verified_at = NOW() WHERE user_id = ?`,
    [userId],
  );

  return { success: true };
}

async function changePassword({
  userId,
  currentPassword,
  newPassword,
  ipAddress,
  userAgent,
  mfaVerified = false,
}) {
  const user = await db.queryOne(
    `SELECT user_id, tenant_id, role, name, email, password_hash, status, totp_enabled, must_change_password
       FROM users WHERE user_id = ?`,
    [userId],
  );

  const valid = await verifyPassword(user.password_hash, currentPassword);
  if (!valid) {
    return { success: false, reason: 'INVALID_CURRENT_PASSWORD' };
  }

  const newHash = await hashPassword(newPassword);

  await db.withTransaction(async (conn) => {
    await db.query(
      `UPDATE users
          SET password_hash = ?, password_changed_at = NOW(), must_change_password = 0
        WHERE user_id = ?`,
      [newHash, userId],
      conn,
    );

    await db.query(
      `UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = ?`,
      [userId],
      conn,
    );
  });

  return issueSession(
    { ...user, must_change_password: 0 },
    { ipAddress, userAgent, mfaVerified: !!mfaVerified },
  );
}

// Always resolves without revealing whether the address is registered — the caller
// returns an identical 202 either way.
async function requestPasswordReset({ email, ipAddress }) {
  const user = await db.queryOne(
    `SELECT user_id, tenant_id, name, email, status FROM users WHERE email = ?`,
    [email],
  );

  if (!user || user.status !== 'active') {
    logger.info({ email }, 'Password reset requested for unknown or inactive account');
    return { issued: false };
  }

  const rawToken = generateToken(LIMITS.TOKEN_BYTES);
  const ttlMinutes = env.app.passwordResetTtlMinutes;

  await db.withTransaction(async (conn) => {
    // Only the newest link stays usable.
    await db.query(
      `UPDATE password_reset_tokens SET used_at = NOW()
        WHERE user_id = ? AND used_at IS NULL`,
      [user.user_id],
      conn,
    );

    await db.query(
      `INSERT INTO password_reset_tokens
         (token_id, user_id, token_hash, expires_at, requested_ip)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)`,
      [generateId(), user.user_id, hashToken(rawToken), ttlMinutes, ipAddress ?? null],
      conn,
    );
  });

  const resetUrl = `${env.app.portalBaseUrl}/reset-password?token=${rawToken}`;

  try {
    await queueNotification({
      tenantId:      user.tenant_id ?? null,
      recipientType: RECIPIENT_TYPES.USER,
      recipientId:   user.user_id,
      channel:       CHANNELS.EMAIL,
      templateKey:   TEMPLATE_KEYS.PASSWORD_RESET,
      variables:     { reset_url: resetUrl, expires_minutes: ttlMinutes },
    });
  } catch (err) {
    // A queue failure must not change the response shape, or it becomes an
    // account-enumeration oracle.
    logger.error({ err, userId: user.user_id }, 'Failed to queue password reset email');
  }

  return { issued: true, userId: user.user_id };
}

async function resetPassword({ token, newPassword }) {
  const tokenHash = hashToken(token);

  const stored = await db.queryOne(
    `SELECT prt.token_id, prt.user_id, prt.expires_at, prt.used_at, u.status
       FROM password_reset_tokens prt
       JOIN users u ON u.user_id = prt.user_id
      WHERE prt.token_hash = ?`,
    [tokenHash],
  );

  // Every failure below returns the same reason so a caller cannot distinguish
  // "never existed" from "already used" or "expired".
  if (!stored || stored.used_at !== null || stored.status !== 'active') {
    return { success: false, reason: 'INVALID_RESET_TOKEN' };
  }

  if (new Date(stored.expires_at) <= new Date()) {
    return { success: false, reason: 'INVALID_RESET_TOKEN' };
  }

  const newHash = await hashPassword(newPassword);

  await db.withTransaction(async (conn) => {
    await db.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE token_id = ?`,
      [stored.token_id],
      conn,
    );

    await db.query(
      `UPDATE users
          SET password_hash = ?, password_changed_at = NOW(),
              must_change_password = 0, failed_login_attempts = 0, locked_until = NULL
        WHERE user_id = ?`,
      [newHash, stored.user_id],
      conn,
    );

    // A reset is a credential change: every existing session dies with it.
    await db.query(
      `UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = ?`,
      [stored.user_id],
      conn,
    );
  });

  return { success: true, userId: stored.user_id };
}

module.exports = {
  login,
  verifyMfa,
  rotateRefreshToken,
  logout,
  logoutAll,
  initiateTotpSetup,
  confirmTotpSetup,
  changePassword,
  requestPasswordReset,
  resetPassword,
};
