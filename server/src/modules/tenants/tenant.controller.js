'use strict';

const tenantService = require('./tenant.service');
const { auditLog }  = require('../../middleware/auditLogger');
const { AUDIT_ACTION } = require('../../config/constants');
const response = require('../../utils/response');

async function getMe(req, res) {
  const result = await tenantService.getMyTenant(req.tenant.tenantId);

  if (!result.success) {
    return response.notFound(res, 'Tenant not found');
  }

  return response.success(res, result.tenant);
}

async function updateMe(req, res) {
  const { tenantId } = req.tenant;
  const result = await tenantService.updateMyTenant(tenantId, req.body);

  auditLog({
    req,
    action:     AUDIT_ACTION.TENANT_UPDATED,
    targetType: 'tenant',
    targetId:   tenantId,
    changes:    result.fields,
  });

  return response.success(res, { tenantId, updated: true });
}

module.exports = {
  getMe,
  updateMe,
};
