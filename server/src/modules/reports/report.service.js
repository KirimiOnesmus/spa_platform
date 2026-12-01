'use strict';

const reportRepo  = require('../../repositories/report.repository');
const db = require('../../config/database');
const { resolveScopedBranchIds } = require('../../utils/branchAccess');

function scopedQuery(ctx) {
  const query = ctx.ctxQuery || {};
  return {
    ...query,
    branchId: undefined,
    branchIds: resolveScopedBranchIds(query.branchId, ctx.ctxUserBranches),
  };
}

async function getDashboard(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const branchIds = resolveScopedBranchIds(ctxQuery.branchId, ctxUserBranches);
  const kpis = await reportRepo.getDashboardKPIs(ctxTenantId, { branchIds });
  return { success: true, data: kpis };
}

async function getMyReport(ctx) {
  const { ctxTenantId, ctxUserId, ctxRole } = ctx;
  const data = await reportRepo.getMyReport(ctxTenantId, ctxUserId, ctxRole, scopedQuery(ctx));
  return {
    success: true,
    data,
    report: { format: ctx.ctxQuery.format, csvType: 'my_report', filename: `my_activity_${ctx.ctxQuery.from ?? 'all'}` },
  };
}

async function getRevenueSummary(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRevenueSummary(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getRevenueTrend(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRevenueTrend(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'revenue_trend', filename: `revenue_trend_${ctxQuery.from ?? 'all'}` } };
}

async function getRevenueByService(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRevenueByService(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'revenue_by_service', filename: `revenue_by_service_${ctxQuery.from ?? 'all'}` } };
}

async function getRevenueByBranch(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRevenueByBranch(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'revenue_by_branch', filename: `revenue_by_branch_${ctxQuery.from ?? 'all'}` } };
}

async function getAppointmentSummary(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getAppointmentSummary(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getAppointmentTrend(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getAppointmentTrend(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'appointment_trend', filename: `appointment_trend_${ctxQuery.from ?? 'all'}` } };
}

async function getPeakHours(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getPeakHours(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'peak_hours', filename: `peak_hours_${ctxQuery.from ?? 'all'}` } };
}

async function getStaffPerformance(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getStaffPerformance(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'staff_performance', filename: `staff_performance_${ctxQuery.from ?? 'all'}` } };
}

async function getCustomerSummary(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getCustomerSummary(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getTopCustomers(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getTopCustomers(ctxTenantId, {
    ...scopedQuery(ctx),
    limit: ctxQuery.limit,
  });
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'top_customers', filename: `top_customers_${ctxQuery.from ?? 'all'}` } };
}

async function getRetention(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRetentionRate(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getInventorySummary(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getInventorySummary(ctxTenantId);
  return { success: true, data: data };
}

async function getInventoryMovements(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getInventoryMovementSummary(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getTopProducts(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getTopSellingProducts(ctxTenantId, {
    ...scopedQuery(ctx),
    limit: ctxQuery.limit,
  });
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'top_products', filename: `top_products_${ctxQuery.from ?? 'all'}` } };
}

async function getRatingsSummary(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getRatingsSummary(ctxTenantId, scopedQuery(ctx));
  return { success: true, data: data };
}

async function getRatingsByService(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const data = await reportRepo.getServiceRatings(ctxTenantId, scopedQuery(ctx));
  return { success: true, data, report: { format: ctxQuery.format, csvType: 'service_ratings', filename: `service_ratings_${ctxQuery.from ?? 'all'}` } };
}

async function getPlatformTenants(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { from, to, format } = ctxQuery;
  const data = await db.query(
    `SELECT
       t.tenant_id,
       t.name                                  AS tenant_name,
       t.status,
       t.subscription_plan,
       COUNT(DISTINCT b.branch_id)             AS branch_count,
       COUNT(DISTINCT u.user_id)               AS user_count,
       COUNT(DISTINCT a.appointment_id)        AS appointment_count,
       COALESCE(SUM(p.amount), 0)              AS total_revenue,
       t.created_at
     FROM tenants t
     LEFT JOIN branches b     ON b.tenant_id   = t.tenant_id AND b.is_active = 1
     LEFT JOIN users u        ON u.tenant_id   = t.tenant_id AND u.status    = 'active'
     LEFT JOIN appointments a ON a.tenant_id   = t.tenant_id
                              AND a.status      = 'completed'
                              AND (CAST(? AS DATE) IS NULL OR DATE(a.scheduled_date) >= ?)
                              AND (CAST(? AS DATE) IS NULL OR DATE(a.scheduled_date) <= ?)
     LEFT JOIN payments p     ON p.tenant_id   = t.tenant_id
                              AND p.status      = 'confirmed'
                              AND (CAST(? AS DATE) IS NULL OR DATE(p.created_at) >= ?)
                              AND (CAST(? AS DATE) IS NULL OR DATE(p.created_at) <= ?)
     GROUP BY t.tenant_id, t.name, t.status, t.subscription_plan, t.created_at
     ORDER BY total_revenue DESC`,
    [from ?? null, from ?? null, to ?? null, to ?? null,
     from ?? null, from ?? null, to ?? null, to ?? null],
  );

  return { success: true, data, report: { format, csvType: 'platform_tenants', filename: 'platform_tenant_report' } };
}

module.exports = {
  getDashboard,
  getMyReport,
  getRevenueSummary,
  getRevenueTrend,
  getRevenueByService,
  getRevenueByBranch,
  getAppointmentSummary,
  getAppointmentTrend,
  getPeakHours,
  getStaffPerformance,
  getCustomerSummary,
  getTopCustomers,
  getRetention,
  getInventorySummary,
  getInventoryMovements,
  getTopProducts,
  getRatingsSummary,
  getRatingsByService,
  getPlatformTenants,
};
