'use strict';

const {
  hasBranchAccess,
  resolveScopedBranchIds,
  applyInFilter,
  assertBranchIdsInScope,
} = require('../../src/utils/branchAccess');

describe('branchAccess', () => {
  const assigned = ['b1', 'b2'];

  test('owner/admin (null) can act on any branch', () => {
    expect(hasBranchAccess('b9', null)).toBe(true);
  });

  test('manager can only act on assigned branches', () => {
    expect(hasBranchAccess('b1', assigned)).toBe(true);
    expect(hasBranchAccess('b9', assigned)).toBe(false);
  });

  test('list without a filter uses assigned branches for managers', () => {
    expect(resolveScopedBranchIds(undefined, assigned)).toEqual(assigned);
    expect(resolveScopedBranchIds(undefined, null)).toBeNull();
  });

  test('requested branch outside scope returns an empty list', () => {
    expect(resolveScopedBranchIds('b9', assigned)).toEqual([]);
  });

  test('applyInFilter no-ops for unrestricted scope', () => {
    const conditions = [];
    const params = [];
    applyInFilter(conditions, params, 'a.branch_id', null);
    expect(conditions).toEqual([]);
    expect(params).toEqual([]);
  });

  test('manager branch ids must all sit in assigned scope', () => {
    expect(assertBranchIdsInScope(['b1'], assigned)).toBe(true);
    expect(assertBranchIdsInScope(['b1', 'b9'], assigned)).toBe(false);
  });
});
