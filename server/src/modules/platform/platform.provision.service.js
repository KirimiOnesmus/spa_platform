'use strict';

const db = require('../../config/database');
const { generateId, encrypt } = require('../../utils/crypto');
const { hashPassword } = require('../../utils/password');
const { enqueueWrite } = require('../../utils/dualWrite');
const { parseOrigin, invalidateWebsiteOriginCache } = require('../../utils/corsOrigins');

function isDuplicateError(err) {
  return err?.code === 'ER_DUP_ENTRY';
}

/**
 * Provision a tenant as one atomic onboarding package.
 *
 * The existing tenant CRUD remains available for lightweight administration.
 * This flow is intentionally separate so partial tenant packages cannot be
 * created when an Owner, branch or payment account fails.
 */
async function provisionTenant(body, actingUserId) {
  const {
    tenant,
    owner,
    branch,
    paymentAccount,
  } = body;

  if (owner?.enabled) {
    owner.passwordHash = await hashPassword(owner.password);
  }

  if (paymentAccount?.enabled) {
    paymentAccount.credentialsRef = encrypt(JSON.stringify(paymentAccount.credentials ?? {}));
  }

  const ids = {
    tenantId: generateId(),
    ownerId: owner?.enabled ? generateId() : null,
    branchId: branch?.enabled ? generateId() : null,
    paymentAccountId: paymentAccount?.enabled ? generateId() : null,
  };

  const mirrorWrites = [];

  try {
    await db.withTransaction(async (conn) => {
      const existingSlug = await db.queryOne(
        'SELECT tenant_id FROM tenants WHERE slug = ? FOR UPDATE',
        [tenant.slug],
        conn,
      );
      if (existingSlug) {
        const err = new Error('TENANT_SLUG_TAKEN');
        err.code = 'TENANT_SLUG_TAKEN';
        throw err;
      }

      if (owner?.enabled) {
        const existingEmail = await db.queryOne(
          'SELECT user_id FROM users WHERE email = ? FOR UPDATE',
          [owner.email.toLowerCase()],
          conn,
        );
        if (existingEmail) {
          const err = new Error('OWNER_EMAIL_TAKEN');
          err.code = 'OWNER_EMAIL_TAKEN';
          throw err;
        }
      }

      const { resolvePlanId } = require('../ai/planAccess');
      const planId = await resolvePlanId(tenant.subscriptionPlan, conn);
      await db.query(
        `INSERT INTO tenants
          (tenant_id, name, slug, logo_path, primary_color, secondary_color,
           status, subscription_plan, default_timezone, plan_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ids.tenantId,
          tenant.name,
          tenant.slug,
          tenant.logoPath ?? null,
          tenant.primaryColor ?? null,
          tenant.secondaryColor ?? null,
          tenant.status,
          tenant.subscriptionPlan,
          tenant.defaultTimezone,
          planId,
        ],
        conn,
      );

      mirrorWrites.push({
        collection: 'tenants', operation: 'INSERT',
        payload: {
          tenant_id: ids.tenantId,
          name: tenant.name,
          slug: tenant.slug,
          logo_path: tenant.logoPath ?? null,
          primary_color: tenant.primaryColor ?? null,
          secondary_color: tenant.secondaryColor ?? null,
          status: tenant.status,
          subscription_plan: tenant.subscriptionPlan,
          default_timezone: tenant.defaultTimezone,
          plan_id: planId,
        },
        primaryKey: ids.tenantId, tenantId: ids.tenantId,
      });

      const websiteOrigin = parseOrigin(tenant.websiteOrigin);
      if (websiteOrigin) {
        await db.query(
          `INSERT INTO tenant_settings (setting_id, tenant_id, setting_key, setting_value, updated_by)
           VALUES (?, ?, 'website_origin', ?, ?)
           ON CONFLICT (tenant_id, setting_key) WHERE branch_id IS NULL
           DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by`,
          [generateId(), ids.tenantId, websiteOrigin, actingUserId],
          conn,
        );
      }

      if (branch?.enabled) {
        await db.query(
          `INSERT INTO branches
            (branch_id, tenant_id, name, location_type, address, town, phone, email,
             timezone, min_advance_notice_hours, max_advance_booking_days,
             cancellation_window_hours, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ids.branchId,
            ids.tenantId,
            branch.name,
            branch.locationType,
            branch.address ?? null,
            branch.town ?? null,
            branch.phone ?? null,
            branch.email ?? null,
            branch.timezone,
            branch.minAdvanceNoticeHours,
            branch.maxAdvanceBookingDays,
            branch.cancellationWindowHours,
            1,
          ],
          conn,
        );

        mirrorWrites.push({
          collection: 'branches', operation: 'INSERT',
          payload: {
            branch_id: ids.branchId,
            tenant_id: ids.tenantId,
            name: branch.name,
            location_type: branch.locationType,
            address: branch.address ?? null,
            town: branch.town ?? null,
            phone: branch.phone ?? null,
            email: branch.email ?? null,
            timezone: branch.timezone,
            min_advance_notice_hours: branch.minAdvanceNoticeHours,
            max_advance_booking_days: branch.maxAdvanceBookingDays,
            cancellation_window_hours: branch.cancellationWindowHours,
            is_active: true,
          },
          primaryKey: ids.branchId, tenantId: ids.tenantId,
        });
      }

      if (owner?.enabled) {
        await db.query(
          `INSERT INTO users
            (user_id, tenant_id, role, name, email, phone, password_hash,
             status, created_by)
           VALUES (?, ?, 'owner', ?, ?, ?, ?, 'active', ?)`,
          [
            ids.ownerId,
            ids.tenantId,
            owner.name,
            owner.email.toLowerCase(),
            owner.phone ?? null,
            owner.passwordHash,
            actingUserId,
          ],
          conn,
        );

        mirrorWrites.push({
          collection: 'users', operation: 'INSERT',
          payload: {
            user_id: ids.ownerId,
            tenant_id: ids.tenantId,
            role: 'owner',
            name: owner.name,
            email: owner.email.toLowerCase(),
            phone: owner.phone ?? null,
            status: 'active',
            created_by: actingUserId,
          },
          primaryKey: ids.ownerId, tenantId: ids.tenantId,
        });
      }

      if (paymentAccount?.enabled) {
        await db.query(
          `INSERT INTO payment_accounts
            (account_id, tenant_id, provider, account_name, credentials_ref,
             is_active, created_by)
           VALUES (?, ?, ?, ?, ?, 1, ?)`,
          [
            ids.paymentAccountId,
            ids.tenantId,
            paymentAccount.provider,
            paymentAccount.accountName,
            paymentAccount.credentialsRef,
            actingUserId,
          ],
          conn,
        );

        mirrorWrites.push({
          collection: 'payment_accounts', operation: 'INSERT',
          payload: {
            account_id: ids.paymentAccountId,
            tenant_id: ids.tenantId,
            provider: paymentAccount.provider,
            account_name: paymentAccount.accountName,
            is_active: true,
            created_by: actingUserId,
          },
          primaryKey: ids.paymentAccountId, tenantId: ids.tenantId,
        });
      }
    });
  } catch (err) {
    if (err.code === 'TENANT_SLUG_TAKEN') return { success: false, reason: 'SLUG_TAKEN' };
    if (err.code === 'OWNER_EMAIL_TAKEN') return { success: false, reason: 'EMAIL_TAKEN' };
    if (isDuplicateError(err)) return { success: false, reason: 'DUPLICATE' };
    throw err;
  }

  // Secondary-store writes happen only after the PostgreSQL transaction commits.
  for (const write of mirrorWrites) enqueueWrite(write);
  if (parseOrigin(tenant.websiteOrigin)) invalidateWebsiteOriginCache();

  return {
    success: true,
    tenantId: ids.tenantId,
    ownerId: ids.ownerId,
    branchId: ids.branchId,
    paymentAccountId: ids.paymentAccountId,
  };
}

module.exports = { provisionTenant };
