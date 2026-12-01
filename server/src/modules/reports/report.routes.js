'use strict';

const { Router } = require('express');
const controller = require('./report.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./report.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove, tenantStaff, systemAdminOnly } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/my', ...common, tenantStaff, validate({ query: validator.getMyReportQuery }), asyncHandler(controller.getMyReport));

router.get('/dashboard', ...common, managerAndAbove, validate({ query: validator.getDashboardQuery }), asyncHandler(controller.getDashboard));

router.get('/revenue/summary', ...common, managerAndAbove, validate({ query: validator.getRevenueSummaryQuery }), asyncHandler(controller.getRevenueSummary));

router.get('/revenue/trend', ...common, managerAndAbove, validate({ query: validator.getRevenueTrendQuery }), asyncHandler(controller.getRevenueTrend));

router.get('/revenue/by-service', ...common, managerAndAbove, validate({ query: validator.getRevenueByServiceQuery }), asyncHandler(controller.getRevenueByService));

router.get('/revenue/by-branch', ...common, ownerAndAbove, validate({ query: validator.getRevenueByBranchQuery }), asyncHandler(controller.getRevenueByBranch));

router.get('/appointments/summary', ...common, managerAndAbove, validate({ query: validator.getAppointmentSummaryQuery }), asyncHandler(controller.getAppointmentSummary));

router.get('/appointments/trend', ...common, managerAndAbove, validate({ query: validator.getAppointmentTrendQuery }), asyncHandler(controller.getAppointmentTrend));

router.get('/appointments/peak-hours', ...common, managerAndAbove, validate({ query: validator.getPeakHoursQuery }), asyncHandler(controller.getPeakHours));

router.get('/staff/performance', ...common, managerAndAbove, validate({ query: validator.getStaffPerformanceQuery }), asyncHandler(controller.getStaffPerformance));

router.get('/customers/summary', ...common, managerAndAbove, validate({ query: validator.getCustomerSummaryQuery }), asyncHandler(controller.getCustomerSummary));

router.get('/customers/top', ...common, managerAndAbove, validate({ query: validator.getTopCustomersQuery }), asyncHandler(controller.getTopCustomers));

router.get('/customers/retention', ...common, ownerAndAbove, validate({ query: validator.getRetentionQuery }), asyncHandler(controller.getRetention));

router.get('/inventory/summary', ...common, managerAndAbove, asyncHandler(controller.getInventorySummary));

router.get('/inventory/movements', ...common, managerAndAbove, validate({ query: validator.getInventoryMovementsQuery }), asyncHandler(controller.getInventoryMovements));

router.get('/inventory/top-products', ...common, managerAndAbove, validate({ query: validator.getTopProductsQuery }), asyncHandler(controller.getTopProducts));

router.get('/ratings/summary', ...common, managerAndAbove, validate({ query: validator.getRatingsSummaryQuery }), asyncHandler(controller.getRatingsSummary));

router.get('/ratings/by-service', ...common, managerAndAbove, validate({ query: validator.getRatingsByServiceQuery }), asyncHandler(controller.getRatingsByService));

router.get('/platform/tenants', authenticate, systemAdminOnly, validate({ query: validator.getPlatformTenantsQuery }), asyncHandler(controller.getPlatformTenants));

module.exports = router;
