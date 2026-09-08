'use strict';

const db = require('../../../config/database');
const { ok, publicBranch } = require('./result');

async function get_branch_information(ctx) {
  const rows = await db.query(
    `SELECT branch_id, name, location_type, address, town, phone, email, description, timezone
       FROM branches
      WHERE tenant_id = ? AND is_active = 1 AND location_type IN ('main', 'branch')
      ORDER BY (location_type = 'main') DESC, name ASC`,
    [ctx.tenantId],
  );
  return ok(rows.map(publicBranch));
}

module.exports = { get_branch_information };
