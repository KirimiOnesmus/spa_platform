'use strict';

jest.mock('../../src/repositories/report.repository', () => ({
  getRevenueSummary: jest.fn(),
  getMyReport: jest.fn(),
}));

const reportRepository = require('../../src/repositories/report.repository');
const reportService = require('../../src/modules/reports/report.service');

describe('report access scoping', () => {
  beforeEach(() => jest.clearAllMocks());

  test('intersects requested report branch with the caller assignments', async () => {
    reportRepository.getRevenueSummary.mockResolvedValue({ total_revenue: 0 });

    await reportService.getRevenueSummary({
      ctxTenantId: 'tenant-a',
      ctxUserBranches: ['branch-a'],
      ctxQuery: { branchId: 'branch-b', from: '2026-01-01' },
    });

    expect(reportRepository.getRevenueSummary).toHaveBeenCalledWith('tenant-a', expect.objectContaining({
      branchId: undefined,
      branchIds: [],
      from: '2026-01-01',
    }));
  });

  test('returns the caller-specific report dataset for staff and dispatch roles', async () => {
    reportRepository.getMyReport.mockResolvedValue({ summary: {}, rows: [] });
    for (const role of ['staff', 'dispatch_officer']) {
      await reportService.getMyReport({
        ctxTenantId: 'tenant-a',
        ctxUserId: 'user-a',
        ctxRole: role,
        ctxUserBranches: ['branch-a'],
        ctxQuery: { branchId: 'branch-a', from: '2026-01-01', to: '2026-01-31', status: 'completed' },
      });
    }
    expect(reportRepository.getMyReport).toHaveBeenNthCalledWith(1, 'tenant-a', 'user-a', 'staff', expect.objectContaining({ branchIds: ['branch-a'], branchId: undefined }));
    expect(reportRepository.getMyReport).toHaveBeenNthCalledWith(2, 'tenant-a', 'user-a', 'dispatch_officer', expect.objectContaining({ branchIds: ['branch-a'], branchId: undefined }));
  });
});
