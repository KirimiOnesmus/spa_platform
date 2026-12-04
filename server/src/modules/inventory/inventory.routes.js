'use strict';

const { Router } = require('express');
const controller = require('./inventory.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./inventory.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff, dispatchAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/categories', ...common, tenantStaff, validate({ query: validator.listProductCategoriesQuery }), asyncHandler(controller.listProductCategories));
router.post('/categories', ...common, managerAndAbove, validate({ body: validator.createProductCategoryBody }), asyncHandler(controller.createProductCategory));

router.get('/products', ...common, tenantStaff, validate({ query: validator.listProductsQuery }), asyncHandler(controller.listProducts));

router.get('/products/low-stock', ...common, managerAndAbove, asyncHandler(controller.listLowStock));

router.get('/products/:productId', ...common, tenantStaff, validate({ params: validator.getProductParams }), asyncHandler(controller.getProduct));

router.post('/products', ...common, managerAndAbove, validate({ body: validator.createProductBody }), asyncHandler(controller.createProduct));

router.patch('/products/:productId', ...common, managerAndAbove, validate({ params: validator.updateProductParams, body: validator.updateProductBody }), asyncHandler(controller.updateProduct));

router.post('/products/:productId/adjust', ...common, managerAndAbove, validate({ params: validator.adjustProductParams, body: validator.adjustProductBody }), asyncHandler(controller.adjustProduct));

router.get('/movements', ...common, managerAndAbove, validate({ query: validator.listMovementsQuery }), asyncHandler(controller.listMovements));

router.get('/transfers', ...common, dispatchAndAbove, validate({ query: validator.listTransfersQuery }), asyncHandler(controller.listTransfers));

router.get('/transfers/:transferId', ...common, dispatchAndAbove, validate({ params: validator.getTransferParams }), asyncHandler(controller.getTransfer));

router.post('/transfers', ...common, dispatchAndAbove, validate({ body: validator.createTransferBody }), asyncHandler(controller.createTransfer));

router.patch('/transfers/:transferId/status', ...common, dispatchAndAbove, validate({ params: validator.updateTransferStatusParams, body: validator.updateTransferStatusBody }), asyncHandler(controller.updateTransferStatus));

module.exports = router;
