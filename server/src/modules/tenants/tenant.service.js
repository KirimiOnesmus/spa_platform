'use strict';

const tenantRepo = require('../../repositories/tenant.repository');


async function getMyTenant(ctxTenantId) {
  const tenant = await tenantRepo.findById(ctxTenantId);
  if (!tenant) {
    return { success: false, reason: 'NOT_FOUND' };
  }
  return { success: true, tenant };
}


async function updateMyTenant(ctxTenantId, body) {
  const fields = {};

  if (body.name)            fields.name             = body.name;
  if (body.primaryColor)    fields.primary_color    = body.primaryColor;
  if (body.secondaryColor)  fields.secondary_color  = body.secondaryColor;
  if (body.defaultTimezone) fields.default_timezone = body.defaultTimezone;

  await tenantRepo.update(ctxTenantId, fields);

  return { success: true, fields };
}

module.exports = {
  getMyTenant,
  updateMyTenant,
};
