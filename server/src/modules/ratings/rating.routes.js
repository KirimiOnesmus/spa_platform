'use strict';

const { Router } = require('express');
const ratingRepo = require('../../repositories/rating.repository');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');
const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const response = require('../../utils/response');
const { auditLog } = require('../../middleware/auditLogger');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

const listQuery = Joi.object({
  published: Joi.boolean().optional(),
  search: Joi.string().trim().max(150).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
});

const ratingIdParam = Joi.object({ ratingId: schemas.uuidParam });

const respondBody = Joi.object({
  ownerResponse: Joi.string().trim().max(2000).allow('', null).optional(),
  publishedAsTestimonial: Joi.boolean().optional(),
}).min(1);

router.get('/', ...common, managerAndAbove, validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { rows, total } = await ratingRepo.findByTenant(req.tenant.tenantId, req.query);
  return response.paginated(res, rows, { total, page: req.query.page, limit: req.query.limit });
}));

router.patch('/:ratingId', ...common, ownerAndAbove, validate({ params: ratingIdParam, body: respondBody }), asyncHandler(async (req, res) => {
  const existing = await ratingRepo.findById(req.params.ratingId, req.tenant.tenantId);
  if (!existing) return response.notFound(res, 'Review not found');
  await ratingRepo.respond(req.params.ratingId, req.tenant.tenantId, req.body);
  auditLog({
    req,
    action: 'rating.responded',
    targetType: 'rating',
    targetId: req.params.ratingId,
    changes: req.body,
  });
  return response.success(res, { ratingId: req.params.ratingId, updated: true });
}));

module.exports = router;
