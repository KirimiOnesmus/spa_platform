"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId } = require("../utils/crypto");

async function findById(tenantId) {
  return db.queryOne(
    `SELECT tenant_id, name, slug, logo_path, primary_color, secondary_color,
            status, subscription_plan, default_timezone, created_at, updated_at
       FROM tenants
      WHERE tenant_id = ?`,
    [tenantId],
  );
}

async function findBySlug(slug) {
  return db.queryOne(
    `SELECT tenant_id, name, slug, status, default_timezone
       FROM tenants WHERE slug = ?`,
    [slug],
  );
}

async function findAll({ status, search, page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push("t.status = ?");
    params.push(status);
  }

  if (search) {
    const q = `%${search}%`;
    conditions.push(`(
      t.name LIKE ? OR t.slug LIKE ? OR
      EXISTS (
        SELECT 1 FROM users u
         WHERE u.tenant_id = t.tenant_id
           AND u.role = 'owner'
           AND (u.name LIKE ? OR u.email LIKE ?)
      )
    )`);
    params.push(q, q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT
         t.tenant_id, t.name, t.slug, t.status, t.subscription_plan,
         t.default_timezone, t.primary_color, t.secondary_color,
         t.created_at, t.updated_at,
         (SELECT u.name FROM users u WHERE u.tenant_id = t.tenant_id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_name,
         (SELECT u.email FROM users u WHERE u.tenant_id = t.tenant_id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_email,
         (SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.tenant_id) AS branch_count,
         (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.tenant_id) AS user_count
         FROM tenants t ${where}
        ORDER BY t.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM tenants t ${where}`, params),
  ]);

  return { rows, total };
}

async function create({
  name,
  slug,
  logoPath,
  primaryColor,
  secondaryColor,
  status,
  subscriptionPlan,
  defaultTimezone,
}) {
  const tenantId = generateId();

  const payload = {
    tenant_id: tenantId,
    name,
    slug,
    logo_path: logoPath ?? null,
    primary_color: primaryColor ?? null,
    secondary_color: secondaryColor ?? null,
    status: status ?? "trial",
    subscription_plan: subscriptionPlan ?? null,
    default_timezone: defaultTimezone ?? "Africa/Nairobi",
  };

  const { resolvePlanId } = require("../modules/ai/planAccess");
  const planId = await resolvePlanId(payload.subscription_plan);
  payload.plan_id = planId;

  await db.query(
    `INSERT INTO tenants
       (tenant_id, name, slug, logo_path, primary_color, secondary_color,
        status, subscription_plan, default_timezone, plan_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    Object.values(payload),
  );

  enqueueWrite({
    collection: "tenants",
    operation: "INSERT",
    payload,
    primaryKey: tenantId,
    tenantId,
  });

  return tenantId;
}

async function update(tenantId, fields) {
  const allowed = [
    "name",
    "slug",
    "logo_path",
    "primary_color",
    "secondary_color",
    "status",
    "subscription_plan",
    "default_timezone",
    "plan_id",
  ];

  const updates = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([key]) => `${key} = ?`);

  if (updates.length === 0) return false;

  const values = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([, val]) => val);

  await db.query(
    `UPDATE tenants SET ${updates.join(", ")}, updated_at = NOW() WHERE tenant_id = ?`,
    [...values, tenantId],
  );

  enqueueWrite({
    collection: "tenants",
    operation: "UPDATE",
    payload: { tenant_id: tenantId, ...fields },
    primaryKey: tenantId,
    tenantId,
  });

  return true;
}



async function findDetailsById(tenantId) {
  const tenant = await db.queryOne(
    `SELECT
       t.tenant_id, t.name, t.slug, t.logo_path, t.primary_color, t.secondary_color,
       t.status, t.subscription_plan, t.default_timezone, t.created_at, t.updated_at,
       owner.user_id AS owner_id, owner.name AS owner_name, owner.email AS owner_email,
       owner.phone AS owner_phone, owner.status AS owner_status, owner.totp_enabled AS owner_totp_enabled
     FROM tenants t
     LEFT JOIN users owner
       ON owner.user_id = (
         SELECT u.user_id FROM users u
          WHERE u.tenant_id = t.tenant_id AND u.role = 'owner'
          ORDER BY u.created_at ASC LIMIT 1
       )
     WHERE t.tenant_id = ?`,
    [tenantId],
  );

  if (!tenant) return null;

  const [branches, users, paymentAccounts, metrics, websiteOrigin] = await Promise.all([
    db.query(
      `SELECT branch_id, name, location_type, address, town, phone, email, timezone,
              min_advance_notice_hours, max_advance_booking_days,
              cancellation_window_hours, is_active, created_at
         FROM branches
        WHERE tenant_id = ?
        ORDER BY is_active DESC, name ASC`,
      [tenantId],
    ),
    db.query(
      `SELECT user_id, name, email, phone, role, status, totp_enabled,
              last_login_at, created_at
         FROM users
        WHERE tenant_id = ?
        ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 WHEN 'dispatch_officer' THEN 2 ELSE 3 END,
                 name ASC`,
      [tenantId],
    ),
    db.query(
      `SELECT account_id, provider, account_name, is_active, created_at, updated_at
         FROM payment_accounts
        WHERE tenant_id = ?
        ORDER BY is_active DESC, provider ASC, account_name ASC`,
      [tenantId],
    ),
    db.queryOne(
      `SELECT
         (SELECT COUNT(*) FROM branches WHERE tenant_id = ?) AS branch_count,
         (SELECT COUNT(*) FROM branches WHERE tenant_id = ? AND is_active = 1) AS active_branch_count,
         (SELECT COUNT(*) FROM users WHERE tenant_id = ?) AS user_count,
         (SELECT COUNT(*) FROM users WHERE tenant_id = ? AND status = 'active') AS active_user_count,
         (SELECT COUNT(*) FROM appointments WHERE tenant_id = ?) AS appointment_count,
         (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE tenant_id = ? AND status = 'confirmed') AS total_revenue`,
      [tenantId, tenantId, tenantId, tenantId, tenantId, tenantId],
    ),
    db.queryOne(
      `SELECT setting_value FROM tenant_settings
        WHERE tenant_id = ? AND setting_key = 'website_origin' AND branch_id IS NULL`,
      [tenantId],
    ),
  ]);

  tenant.website_origin = websiteOrigin?.setting_value ?? '';

  return { tenant, owner: tenant.owner_id ? {
    id: tenant.owner_id,
    name: tenant.owner_name,
    email: tenant.owner_email,
    phone: tenant.owner_phone,
    status: tenant.owner_status,
    totpEnabled: !!tenant.owner_totp_enabled,
  } : null, branches, users, paymentAccounts, metrics };
}


async function updateManagementPackage(tenantId, { tenantFields = {}, owner, branches, paymentAccounts, websiteOrigin, actingUserId }) {
  const { encrypt } = require('../utils/crypto');
  const { hashPassword } = require('../utils/password');
  const mirrorWrites = [];
  const result = { ownerUpdated: false, branchesUpdated: 0, paymentAccountsUpdated: 0 };

  await db.withTransaction(async (conn) => {
    const tenant = await db.queryOne('SELECT tenant_id FROM tenants WHERE tenant_id = ? FOR UPDATE', [tenantId], conn);
    if (!tenant) {
      const err = new Error('TENANT_NOT_FOUND');
      err.code = 'TENANT_NOT_FOUND';
      throw err;
    }

    const tenantAllowed = ['name', 'slug', 'logo_path', 'primary_color', 'secondary_color', 'subscription_plan', 'default_timezone', 'plan_id'];
    const tenantEntries = Object.entries(tenantFields).filter(([key]) => tenantAllowed.includes(key));
    if (tenantEntries.length) {
      const updates = tenantEntries.map(([key]) => `${key} = ?`).join(', ');
      const values = tenantEntries.map(([, value]) => value);
      await db.query(`UPDATE tenants SET ${updates}, updated_at = NOW() WHERE tenant_id = ?`, [...values, tenantId], conn);
      mirrorWrites.push({ collection: 'tenants', operation: 'UPDATE', payload: { tenant_id: tenantId, ...tenantFields }, primaryKey: tenantId, tenantId });
    }

    if (websiteOrigin !== undefined) {
      const origin = require('../utils/corsOrigins').parseOrigin(websiteOrigin) || '';
      await db.query(
        `INSERT INTO tenant_settings (setting_id, tenant_id, setting_key, setting_value, updated_by)
         VALUES (?, ?, 'website_origin', ?, ?)
         ON CONFLICT (tenant_id, setting_key) WHERE branch_id IS NULL
         DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by`,
        [generateId(), tenantId, origin, actingUserId],
        conn,
      );
    }

    if (owner) {
      const ownerId = owner.userId || owner.id;
      if (ownerId) {
        const existingOwner = await db.queryOne(
          `SELECT user_id, email FROM users WHERE user_id = ? AND tenant_id = ? AND role = 'owner' FOR UPDATE`,
          [ownerId, tenantId], conn,
        );
        if (!existingOwner) {
          const err = new Error('OWNER_NOT_FOUND'); err.code = 'OWNER_NOT_FOUND'; throw err;
        }

        if (owner.email && owner.email.toLowerCase() !== existingOwner.email.toLowerCase()) {
          const emailOwner = await db.queryOne(
            'SELECT user_id FROM users WHERE email = ? AND user_id <> ? FOR UPDATE',
            [owner.email.toLowerCase(), ownerId], conn,
          );
          if (emailOwner) {
            const err = new Error('OWNER_EMAIL_TAKEN'); err.code = 'OWNER_EMAIL_TAKEN'; throw err;
          }
        }

        const updates = [];
        const values = [];
        if (owner.name !== undefined) { updates.push('name = ?'); values.push(owner.name); }
        if (owner.email !== undefined) { updates.push('email = ?'); values.push(owner.email.toLowerCase()); }
        if (owner.phone !== undefined) { updates.push('phone = ?'); values.push(owner.phone || null); }
        if (owner.status !== undefined) { updates.push('status = ?'); values.push(owner.status); }
        if (owner.password) { updates.push('password_hash = ?'); values.push(await hashPassword(owner.password)); }
        if (updates.length) {
          await db.query(`UPDATE users SET ${updates.join(', ')}, updated_at = NOW() WHERE user_id = ? AND tenant_id = ?`, [...values, ownerId, tenantId], conn);
          mirrorWrites.push({ collection: 'users', operation: 'UPDATE', payload: { user_id: ownerId, tenant_id: tenantId, ...Object.fromEntries(updates.map((u, i) => [u.split(' = ')[0], values[i]])) }, primaryKey: ownerId, tenantId });
          result.ownerUpdated = true;
        }
      }
    }

    if (Array.isArray(branches)) {
      for (const branch of branches) {
        if (!branch?.branchId) continue;
        const existingBranch = await db.queryOne('SELECT branch_id FROM branches WHERE branch_id = ? AND tenant_id = ? FOR UPDATE', [branch.branchId, tenantId], conn);
        if (!existingBranch) {
          const err = new Error('BRANCH_NOT_FOUND'); err.code = 'BRANCH_NOT_FOUND'; throw err;
        }
        if (branch.locationType === 'main') {
          await db.query(
            `UPDATE branches SET location_type = 'branch' WHERE tenant_id = ? AND location_type = 'main' AND branch_id <> ?`,
            [tenantId, branch.branchId],
            conn,
          );
        }
        const map = {
          name: branch.name,
          location_type: branch.locationType,
          address: branch.address,
          town: branch.town,
          phone: branch.phone,
          email: branch.email,
          timezone: branch.timezone,
          min_advance_notice_hours: branch.minAdvanceNoticeHours,
          max_advance_booking_days: branch.maxAdvanceBookingDays,
          cancellation_window_hours: branch.cancellationWindowHours,
          is_active: branch.isActive,
        };
        const entries = Object.entries(map).filter(([, value]) => value !== undefined);
        if (!entries.length) continue;
        const updates = entries.map(([key]) => `${key} = ?`).join(', ');
        const values = entries.map(([, value]) => value);
        await db.query(`UPDATE branches SET ${updates} WHERE branch_id = ? AND tenant_id = ?`, [...values, branch.branchId, tenantId], conn);
        mirrorWrites.push({ collection: 'branches', operation: 'UPDATE', payload: { branch_id: branch.branchId, tenant_id: tenantId, ...map }, primaryKey: branch.branchId, tenantId });
        result.branchesUpdated += 1;
      }
    }

    if (Array.isArray(paymentAccounts)) {
      for (const account of paymentAccounts) {
        if (!account?.accountId) continue;
        const existingAccount = await db.queryOne('SELECT account_id FROM payment_accounts WHERE account_id = ? AND tenant_id = ? FOR UPDATE', [account.accountId, tenantId], conn);
        if (!existingAccount) {
          const err = new Error('PAYMENT_ACCOUNT_NOT_FOUND'); err.code = 'PAYMENT_ACCOUNT_NOT_FOUND'; throw err;
        }
        const updates = [];
        const values = [];
        if (account.provider !== undefined) { updates.push('provider = ?'); values.push(account.provider); }
        if (account.accountName !== undefined) { updates.push('account_name = ?'); values.push(account.accountName); }
        if (account.isActive !== undefined) { updates.push('is_active = ?'); values.push(Boolean(account.isActive)); }
        if (account.credentials !== undefined && account.credentials !== null) {
          updates.push('credentials_ref = ?'); values.push(encrypt(JSON.stringify(account.credentials)));
        }
        if (!updates.length) continue;
        await db.query(`UPDATE payment_accounts SET ${updates.join(', ')}, updated_at = NOW() WHERE account_id = ? AND tenant_id = ?`, [...values, account.accountId, tenantId], conn);
        mirrorWrites.push({ collection: 'payment_accounts', operation: 'UPDATE', payload: { account_id: account.accountId, tenant_id: tenantId, provider: account.provider, account_name: account.accountName, is_active: account.isActive }, primaryKey: account.accountId, tenantId });
        result.paymentAccountsUpdated += 1;
      }
    }
  });

  for (const write of mirrorWrites) enqueueWrite(write);
  if (websiteOrigin !== undefined) require('../utils/corsOrigins').invalidateWebsiteOriginCache();
  return result;
}

module.exports = { findById, findBySlug, findAll, findDetailsById, create, update, updateManagementPackage };
