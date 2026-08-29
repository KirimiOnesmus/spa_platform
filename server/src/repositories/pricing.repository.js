"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId } = require("../utils/crypto");

async function findById(ruleId, tenantId) {
  return db.queryOne(
    `SELECT pr.*, s.name AS service_name, b.name AS branch_name
       FROM pricing_rules pr
       LEFT JOIN services  s ON s.service_id = pr.service_id
       LEFT JOIN branches  b ON b.branch_id  = pr.branch_id
      WHERE pr.rule_id = ? AND pr.tenant_id = ?`,
    [ruleId, tenantId],
  );
}

async function findByTenant(
  tenantId,
  { serviceId, branchId, activeOnly = true, page = 1, limit = 20 } = {},
) {
  const offset = (page - 1) * limit;
  const conditions = ["pr.tenant_id = ?"];
  const params = [tenantId];

  if (serviceId) {
    conditions.push("pr.service_id = ?");
    params.push(serviceId);
  }
  if (branchId) {
    conditions.push("pr.branch_id  = ?");
    params.push(branchId);
  }
  if (activeOnly) {
    conditions.push("pr.is_active   = 1");
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT pr.rule_id, pr.rule_name, pr.rule_type, pr.adjustment_type,
              pr.adjustment_value, pr.day_of_week, pr.time_from, pr.time_to,
              pr.valid_from, pr.valid_to, pr.priority, pr.is_active,
              s.name AS service_name, b.name AS branch_name
         FROM pricing_rules pr
         LEFT JOIN services s ON s.service_id = pr.service_id
         LEFT JOIN branches b ON b.branch_id  = pr.branch_id
         ${where}
        ORDER BY pr.priority DESC, pr.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM pricing_rules pr ${where}`, params),
  ]);

  return { rows, total };
}

async function create({
  tenantId,
  serviceId,
  branchId,
  ruleName,
  ruleType,
  adjustmentType,
  adjustmentValue,
  minPrice,
  maxPrice,
  dayOfWeek,
  timeFrom,
  timeTo,
  validFrom,
  validTo,
  priority,
  createdBy,
}) {
  const ruleId = generateId();
  const payload = {
    rule_id: ruleId,
    tenant_id: tenantId,
    service_id: serviceId ?? null,
    branch_id: branchId ?? null,
    rule_name: ruleName,
    rule_type: ruleType,
    adjustment_type: adjustmentType ?? "fixed",
    adjustment_value: adjustmentValue,
    min_price: minPrice ?? null,
    max_price: maxPrice ?? null,
    day_of_week: dayOfWeek ?? null,
    time_from: timeFrom ?? null,
    time_to: timeTo ?? null,
    valid_from: validFrom ?? null,
    valid_to: validTo ?? null,
    priority: priority ?? 0,
    is_active: 1,
    created_by: createdBy ?? null,
  };

  await db.query(
    `INSERT INTO pricing_rules
       (rule_id, tenant_id, service_id, branch_id, rule_name, rule_type,
        adjustment_type, adjustment_value, min_price, max_price,
        day_of_week, time_from, time_to, valid_from, valid_to, priority, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.rule_id,
      payload.tenant_id,
      payload.service_id,
      payload.branch_id,
      payload.rule_name,
      payload.rule_type,
      payload.adjustment_type,
      payload.adjustment_value,
      payload.min_price,
      payload.max_price,
      payload.day_of_week,
      payload.time_from,
      payload.time_to,
      payload.valid_from,
      payload.valid_to,
      payload.priority,
      payload.created_by,
    ],
  );

  enqueueWrite({
    collection: "pricing_rules",
    operation: "INSERT",
    payload,
    primaryKey: ruleId,
    tenantId,
  });
  return ruleId;
}

async function update(ruleId, tenantId, fields) {
  const allowed = [
    "rule_name",
    "rule_type",
    "adjustment_type",
    "adjustment_value",
    "min_price",
    "max_price",
    "day_of_week",
    "time_from",
    "time_to",
    "valid_from",
    "valid_to",
    "priority",
    "is_active",
  ];

  const updates = Object.entries(fields)
    .filter(([k]) => allowed.includes(k))
    .map(([k]) => `${k} = ?`);
  if (!updates.length) return false;
  const values = Object.entries(fields)
    .filter(([k]) => allowed.includes(k))
    .map(([, v]) => v);

  await db.query(
    `UPDATE pricing_rules SET ${updates.join(", ")}, updated_at = NOW()
      WHERE rule_id = ? AND tenant_id = ?`,
    [...values, ruleId, tenantId],
  );

  enqueueWrite({
    collection: "pricing_rules",
    operation: "UPDATE",
    payload: { rule_id: ruleId, tenant_id: tenantId, ...fields },
    primaryKey: ruleId,
    tenantId,
  });
  return true;
}

async function remove(ruleId, tenantId) {
  await db.query(
    "UPDATE pricing_rules SET is_active = 0 WHERE rule_id = ? AND tenant_id = ?",
    [ruleId, tenantId],
  );
  enqueueWrite({
    collection: "pricing_rules",
    operation: "UPDATE",
    payload: { rule_id: ruleId, tenant_id: tenantId, is_active: 0 },
    primaryKey: ruleId,
    tenantId,
  });
}

module.exports = { findById, findByTenant, create, update, remove };
