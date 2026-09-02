'use strict';

const serviceRepo = require('../../../repositories/service.repository');
const { fail, ok, denied, publicService } = require('./result');
const { matchCatalogue } = require('./catalogueSearch');

async function search_services(ctx, args = {}) {
  const query = String(args.query || args.service || '').trim();
  const { rows } = await serviceRepo.findByTenant(ctx.tenantId, { activeOnly: true, page: 1, limit: 50 });
  const filtered = matchCatalogue(rows, query, ['name', 'description', 'category_name']);
  return ok(filtered.map(publicService));
}

async function get_service_details(ctx, args = {}) {
  const serviceId = args.serviceId || args.service_id;
  if (!serviceId) return fail('serviceId is required');
  const service = await serviceRepo.findById(serviceId);
  if (!service || service.tenant_id !== ctx.tenantId) return denied('Service not found for this salon');
  return ok(publicService(service));
}

module.exports = { search_services, get_service_details };
