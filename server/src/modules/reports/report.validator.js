'use strict';

const Joi = require('joi');

const dateRangeQuery = Joi.object({
  from:        Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to:          Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  branchId:    Joi.string().uuid().optional(),
  granularity: Joi.string().valid('daily','weekly','monthly').default('daily'),
  format:      Joi.string().valid('json','csv').default('json'),
  limit:       Joi.number().integer().min(1).max(100).default(20),
});

const getDashboardQuery = Joi.object({ branchId: Joi.string().uuid().optional() });

const getRevenueSummaryQuery = dateRangeQuery;

const getRevenueTrendQuery = dateRangeQuery;

const getRevenueByServiceQuery = dateRangeQuery;

const getRevenueByBranchQuery = dateRangeQuery;

const getAppointmentSummaryQuery = dateRangeQuery.keys({
    staffId: Joi.string().uuid().optional(),
  });

const getAppointmentTrendQuery = dateRangeQuery;

const getPeakHoursQuery = dateRangeQuery;

const getStaffPerformanceQuery = dateRangeQuery;

const getCustomerSummaryQuery = dateRangeQuery;

const getTopCustomersQuery = dateRangeQuery;

const getRetentionQuery = dateRangeQuery;

const getInventoryMovementsQuery = dateRangeQuery;

const getTopProductsQuery = dateRangeQuery;

const getRatingsSummaryQuery = dateRangeQuery;

const getRatingsByServiceQuery = dateRangeQuery;

const getPlatformTenantsQuery = Joi.object({
    from:   Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    format: Joi.string().valid('json','csv').default('json'),
  });

module.exports = {
  getDashboardQuery,
  getRevenueSummaryQuery,
  getRevenueTrendQuery,
  getRevenueByServiceQuery,
  getRevenueByBranchQuery,
  getAppointmentSummaryQuery,
  getAppointmentTrendQuery,
  getPeakHoursQuery,
  getStaffPerformanceQuery,
  getCustomerSummaryQuery,
  getTopCustomersQuery,
  getRetentionQuery,
  getInventoryMovementsQuery,
  getTopProductsQuery,
  getRatingsSummaryQuery,
  getRatingsByServiceQuery,
  getPlatformTenantsQuery,
};
