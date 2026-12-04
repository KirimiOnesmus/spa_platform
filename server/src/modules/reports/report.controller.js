'use strict';

const reportService = require('./report.service');
const { toCSV, setCsvHeaders, COLUMN_DEFS } = require('../../utils/reportExport');
const response = require('../../utils/response');

function sendReport(res, data, { format, csvType, filename }) {
  if (format === 'csv') {
    const def = csvType === 'platform_tenants'
      ? {
          columns: ['tenant_name','status','subscription_plan','branch_count','user_count','appointment_count','total_revenue','created_at'],
          headers: {
            tenant_name: 'Tenant', status: 'Status', subscription_plan: 'Plan', branch_count: 'Branches',
            user_count: 'Users', appointment_count: 'Appointments', total_revenue: 'Revenue (KES)', created_at: 'Joined',
          },
        }
      : (COLUMN_DEFS[csvType] ?? {});
    const rows = csvType === 'my_report' ? (data?.rows ?? []) : Array.isArray(data) ? data : [data];
    const csv = toCSV(rows, def);
    setCsvHeaders(res, filename);
    return res.send(csv);
  }
  return response.success(res, data);
}

async function getMyReport(req, res) {
  const result = await reportService.getMyReport({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) {
    if (result.report.format === 'csv') return sendReport(res, result.data, result.report);
    return response.paginated(res, result.data.rows, {
      total: result.data.total,
      page: result.data.page,
      limit: result.data.limit,
      summary: result.data.summary,
    });
  }
  return response.success(res, result.data);
}

async function getDashboard(req, res) {
  const result = await reportService.getDashboard({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRevenueSummary(req, res) {
  const result = await reportService.getRevenueSummary({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRevenueTrend(req, res) {
  const result = await reportService.getRevenueTrend({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRevenueByService(req, res) {
  const result = await reportService.getRevenueByService({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRevenueByBranch(req, res) {
  const result = await reportService.getRevenueByBranch({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getAppointmentSummary(req, res) {
  const result = await reportService.getAppointmentSummary({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getAppointmentTrend(req, res) {
  const result = await reportService.getAppointmentTrend({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getPeakHours(req, res) {
  const result = await reportService.getPeakHours({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getStaffPerformance(req, res) {
  const result = await reportService.getStaffPerformance({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getCustomerSummary(req, res) {
  const result = await reportService.getCustomerSummary({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getTopCustomers(req, res) {
  const result = await reportService.getTopCustomers({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRetention(req, res) {
  const result = await reportService.getRetention({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getInventorySummary(req, res) {
  const result = await reportService.getInventorySummary({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getInventoryMovements(req, res) {
  const result = await reportService.getInventoryMovements({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getTopProducts(req, res) {
  const result = await reportService.getTopProducts({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRatingsSummary(req, res) {
  const result = await reportService.getRatingsSummary({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getRatingsByService(req, res) {
  const result = await reportService.getRatingsByService({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

async function getPlatformTenants(req, res) {
  const result = await reportService.getPlatformTenants({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });
  if (result.report) return sendReport(res, result.data, result.report);
  return response.success(res, result.data);
}

module.exports = {
  getMyReport,
  getDashboard,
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
