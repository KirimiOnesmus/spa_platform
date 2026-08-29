'use strict';

const db            = require('../config/database');
const { forbidden, notFound, badRequest } = require('../utils/response');
const { ROLES, TENANT_STATUS } = require('../config/constants');
const logger        = require('../utils/logger');


async function requireTenantContext(req, res, next) {
  try {

    if (req.user.role === ROLES.SYSTEM_ADMIN) {
      // System admins have no tenantId on their token, so tenant-scoped
      // endpoints (reports, appointments, orders, etc.) have nothing to
      // filter by. Previously this fell through with req.tenant = null,
      // which meant `undefined` was passed straight into SQL bind params
      // downstream and crashed with a 500 ("Bind parameters must not
      // contain undefined"). Require an explicit ?tenantId= so an admin
      // can still drill into a specific tenant's data, and fail clearly
      // otherwise instead of leaving it to blow up in the query layer.
      const impersonatedTenantId = req.query?.tenantId;

      if (!impersonatedTenantId) {
        return badRequest(
          res,
          'This endpoint returns data for a single tenant. System admins must pass ?tenantId=<id>, or use /reports/platform/tenants for a cross-tenant view.',
        );
      }

      const tenant = await db.queryOne(
        `SELECT
           tenant_id,
           name,
           slug,
           status,
           default_timezone
         FROM tenants
         WHERE tenant_id = ?`,
        [impersonatedTenantId],
      );

      if (!tenant) {
        return notFound(res, 'Tenant not found');
      }

      req.tenant = {
        tenantId:        tenant.tenant_id,
        name:            tenant.name,
        slug:            tenant.slug,
        status:          tenant.status,
        defaultTimezone: tenant.default_timezone,
      };
      return next();
    }

    const { tenantId } = req.user;

    if (!tenantId) {
      logger.warn(
        { userId: req.user.userId, role: req.user.role },
        'Non-admin user has no tenantId in token',
      );
      return forbidden(res, 'Tenant context missing');
    }

    const tenant = await db.queryOne(
      `SELECT
         tenant_id,
         name,
         slug,
         status,
         default_timezone
       FROM tenants
       WHERE tenant_id = ?`,
      [tenantId],
    );

    if (!tenant) {
      logger.warn({ tenantId, userId: req.user.userId }, 'Tenant not found');
      return notFound(res, 'Tenant not found');
    }

    if (tenant.status === TENANT_STATUS.SUSPENDED) {
      return forbidden(res, 'Tenant account is suspended');
    }

    if (tenant.status === TENANT_STATUS.CLOSED) {
      return forbidden(res, 'Tenant account is closed');
    }

    req.tenant = {
      tenantId:        tenant.tenant_id,
      name:            tenant.name,
      slug:            tenant.slug,
      status:          tenant.status,
      defaultTimezone: tenant.default_timezone,
    };

    next();
  } catch (err) {
    logger.error({ err }, 'Tenant context middleware error');
    return forbidden(res, 'Tenant context resolution failed');
  }
}


function assertTenantOwnership(resourceTenantId, req) {
  if (req.user.role === ROLES.SYSTEM_ADMIN) return true;
  return resourceTenantId === req.user.tenantId;
}

module.exports = { requireTenantContext, assertTenantOwnership };
