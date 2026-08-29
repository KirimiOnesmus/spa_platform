'use strict';

const db                  = require('../../config/database');
const { hashPassword, verifyPassword, needsRehash } = require('../../utils/password');
const { issueAccessToken, generateRefreshToken, refreshTokenExpiresAt } = require('../../utils/token');
const { hashToken, generateId, generateToken }   = require('../../utils/crypto');
const { generateTotpSecret, generateQrCode, verifyTotp, encryptTotpSecret } = require('../../utils/totp');
const { ROLES, MFA_REQUIRED_ROLES, LIMITS }      = require('../../config/constants');
const logger              = require('../../utils/logger');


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
    return { success: false, reason: 'ACCOUNT_INACTIVE' };
  }


  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return { success: false, reason: 'ACCOUNT_LOCKED', lockedUntil: user.locked_until };
  }


  if (!passwordValid) {
    await handleFailedLogin(user.user_id, user.failed_login_attempts);
    return { success: false, reason: 'INVALID_CREDENTIALS' };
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
       ON DUPLICATE KEY UPDATE token_hash = VALUES(token_hash), expires_at = VALUES(expires_at)`,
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
       (token_id, user_id, tenant_id, token_hash, family_id, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId(),
      user.user_id,
      user.tenant_id ?? null,
      tokenHash,
      familyId,
      ipAddress   ?? null,
      userAgent?.slice(0, 500) ?? null,
      expiresAt,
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

  await db.query(
    `INSERT INTO refresh_tokens
       (token_id, user_id, tenant_id, token_hash, family_id, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId(),
      stored.user_id,
      stored.tenant_id,
      newHash,
      stored.family_id, 
      ipAddress ?? null,
      userAgent?.slice(0, 500) ?? null,
      expiresAt,
    ],
  );

  const accessToken = issueAccessToken({
    userId:      stored.user_id,
    role:        stored.role,
    tenantId:    stored.tenant_id,
    mfaVerified: !!stored.totp_enabled, 
  });

  return {
    success:      true,
    accessToken,
    refreshToken: newRawToken,
    expiresAt,
  };
}


async function logout({ rawToken }) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await db.query(
    `UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = ?`,
    [tokenHash],
  );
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

  if (newAttempts >= LIMITS.MAX_LOGIN_ATTEMPTS) {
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

async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await db.queryOne(
    `SELECT password_hash FROM users WHERE user_id = ?`,
    [userId],
  );

  const valid = await verifyPassword(user.password_hash, currentPassword);
  if (!valid) {
    return { success: false, reason: 'INVALID_CURRENT_PASSWORD' };
  }

  const newHash = await hashPassword(newPassword);

  await db.withTransaction(async (conn) => {
    await db.query(
      `UPDATE users SET password_hash = ?, password_changed_at = NOW() WHERE user_id = ?`,
      [newHash, userId],
      conn,
    );
  
    await db.query(
      `UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = ?`,
      [userId],
      conn,
    );
  });

  return { success: true };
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
};
