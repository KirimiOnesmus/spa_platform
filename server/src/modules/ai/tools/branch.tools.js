'use strict';

const db = require('../../../config/database');
const { ok, publicBranch } = require('./result');

async function get_branch_information(ctx) {
  const rows = await db.query(
    `SELECT branch_id, name, address, phone, email, timezone
       FROM branches
      WHERE tenant_id = ? AND is_active = 1 AND location_type = 'branch'
      ORDER BY name ASC`,
    [ctx.tenantId],
  );
  return ok(rows.map(publicBranch));
}

module.exports = { get_branch_information };
