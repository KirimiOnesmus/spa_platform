"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId } = require("../utils/crypto");

async function findAssignedBranches(serviceId, tenantId) {
  return db.query(
    `SELECT b.branch_id, b.name, b.location_type, b.town
       FROM branch_services bs
       JOIN branches b ON b.branch_id = bs.branch_id AND b.tenant_id = bs.tenant_id
      WHERE bs.service_id = ? AND bs.tenant_id = ? AND bs.is_available = 1
      ORDER BY (b.location_type = 'main') DESC, b.name ASC`,
    [serviceId, tenantId],
  );
}

async function findById(serviceId) {
  return db.queryOne(
    `SELECT s.*, sc.name AS category_name,
            promo.discount_value AS promotion_percent,
            CASE WHEN promo.discount_value IS NULL THEN s.base_price ELSE ROUND(s.base_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price
       FROM services s
       LEFT JOIN service_categories sc ON sc.category_id = s.category_id
       LEFT JOIN LATERAL (
         SELECT pr.discount_value FROM promotions pr
          WHERE pr.tenant_id = s.tenant_id AND pr.is_active = 1 AND pr.discount_type = 'percentage'
            AND pr.applies_to IN ('all','services') AND pr.branch_id IS NULL
            AND pr.valid_from <= CURRENT_TIMESTAMP AND pr.valid_to >= CURRENT_TIMESTAMP
            AND (NOT EXISTS (SELECT 1 FROM promotion_service_rules x WHERE x.promotion_id = pr.promotion_id)
                 OR EXISTS (SELECT 1 FROM promotion_service_rules x WHERE x.promotion_id = pr.promotion_id AND x.service_id = s.service_id))
          ORDER BY pr.discount_value DESC LIMIT 1
       ) promo ON (1 = 1)
      WHERE s.service_id = ?`,
    [serviceId],
  );
}

async function findByTenant(
  tenantId,
  { categoryId, search, activeOnly = true, page = 1, limit = 20 } = {},
) {
  const offset = (page - 1) * limit;
  const conditions = ["s.tenant_id = ?"];
  const params = [tenantId];

  if (activeOnly) {
    conditions.push("s.is_active = 1");
  }
  if (categoryId) {
    conditions.push("s.category_id = ?");
    params.push(categoryId);
  }
  if (search) {
    conditions.push('(s.name ILIKE ? OR EXISTS (SELECT 1 FROM service_categories sc WHERE sc.category_id = s.category_id AND sc.name ILIKE ?))');
    params.push(`%${search}%`, `%${search}%`);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT s.service_id, s.tenant_id, s.category_id, s.name, s.description, s.image_url,
              s.duration_minutes, s.base_price, s.deposit_required, s.deposit_amount,
              s.is_active, s.display_order, s.created_at,
              sc.name AS category_name,
              promo.discount_value AS promotion_percent,
              CASE WHEN promo.discount_value IS NULL THEN s.base_price ELSE ROUND(s.base_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price
         FROM services s
         LEFT JOIN service_categories sc ON sc.category_id = s.category_id
         LEFT JOIN LATERAL (
           SELECT pr.discount_value FROM promotions pr
            WHERE pr.tenant_id = s.tenant_id AND pr.is_active = 1 AND pr.discount_type = 'percentage'
              AND pr.applies_to IN ('all','services') AND pr.branch_id IS NULL
              AND pr.valid_from <= CURRENT_TIMESTAMP AND pr.valid_to >= CURRENT_TIMESTAMP
              AND (NOT EXISTS (SELECT 1 FROM promotion_service_rules x WHERE x.promotion_id = pr.promotion_id)
                   OR EXISTS (SELECT 1 FROM promotion_service_rules x WHERE x.promotion_id = pr.promotion_id AND x.service_id = s.service_id))
            ORDER BY pr.discount_value DESC LIMIT 1
         ) promo ON (1 = 1)
         ${where}
        ORDER BY s.display_order ASC, s.name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM services s ${where}`, params),
  ]);

  return { rows, total };
}

async function findByBranch(branchId, tenantId) {
  return db.query(
    `SELECT s.service_id, s.name, s.description, s.image_url, s.duration_minutes,
            s.base_price, s.deposit_required, s.deposit_amount,
            bs.custom_price, bs.custom_duration, bs.is_available,
            sc.name AS category_name,
            COALESCE(bs.custom_price, s.base_price)       AS effective_price,
            COALESCE(bs.custom_duration, s.duration_minutes) AS effective_duration
       FROM branch_services bs
       JOIN services s         ON s.service_id  = bs.service_id
       LEFT JOIN service_categories sc ON sc.category_id = s.category_id
      WHERE bs.branch_id  = ?
        AND bs.tenant_id  = ?
        AND bs.is_available = 1
        AND s.is_active   = 1
      ORDER BY s.display_order ASC, s.name ASC`,
    [branchId, tenantId],
  );
}

async function create({
  tenantId,
  categoryId,
  name,
  description,
  imageUrl,
  durationMinutes,
  basePrice,
  depositRequired,
  depositAmount,
  displayOrder,
}) {
  const serviceId = generateId();
  const payload = {
    service_id: serviceId,
    tenant_id: tenantId,
    category_id: categoryId ?? null,
    name,
    description: description ?? null,
    image_url: imageUrl ?? null,
    duration_minutes: durationMinutes ?? 60,
    base_price: basePrice ?? 0,
    deposit_required: depositRequired ? 1 : 0,
    deposit_amount: depositAmount ?? null,
    display_order: displayOrder ?? 0,
    is_active: 1,
  };

  await db.query(
    `INSERT INTO services
       (service_id, tenant_id, category_id, name, description, image_url, duration_minutes,
        base_price, deposit_required, deposit_amount, display_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.service_id,
      payload.tenant_id,
      payload.category_id,
      payload.name,
      payload.description,
      payload.image_url,
      payload.duration_minutes,
      payload.base_price,
      payload.deposit_required,
      payload.deposit_amount,
      payload.display_order,
      payload.is_active,
    ],
  );

  enqueueWrite({
    collection: "services",
    operation: "INSERT",
    payload,
    primaryKey: serviceId,
    tenantId,
  });
  return serviceId;
}

async function update(serviceId, tenantId, fields) {
  const allowed = [
    "name",
    "description",
    "image_url",
    "duration_minutes",
    "base_price",
    "deposit_required",
    "deposit_amount",
    "category_id",
    "display_order",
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
    `UPDATE services SET ${updates.join(", ")}, updated_at = NOW() WHERE service_id = ? AND tenant_id = ?`,
    [...values, serviceId, tenantId],
  );
  enqueueWrite({
    collection: "services",
    operation: "UPDATE",
    payload: { service_id: serviceId, tenant_id: tenantId, ...fields },
    primaryKey: serviceId,
    tenantId,
  });
  return true;
}

async function assignToBranch({
  branchId,
  serviceId,
  tenantId,
  customPrice,
  customDuration,
}) {
  const id = generateId();
  await db.query(
    `INSERT INTO branch_services (branch_service_id, branch_id, tenant_id, service_id, custom_price, custom_duration)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (branch_id, service_id) DO UPDATE SET custom_price = EXCLUDED.custom_price, custom_duration = EXCLUDED.custom_duration, is_available = 1`,
    [
      id,
      branchId,
      tenantId,
      serviceId,
      customPrice ?? null,
      customDuration ?? null,
    ],
  );
  enqueueWrite({
    collection: "branch_services",
    operation: "INSERT",
    payload: {
      branch_service_id: id,
      branch_id: branchId,
      service_id: serviceId,
      tenant_id: tenantId,
    },
    primaryKey: id,
    tenantId,
  });
}

async function removeFromBranch({ branchId, serviceId }) {
  await db.query(
    `UPDATE branch_services SET is_available = 0 WHERE branch_id = ? AND service_id = ?`,
    [branchId, serviceId],
  );
}

async function findCategories(tenantId) {
  return db.query(
    `SELECT category_id, name, description, display_order, is_active
       FROM service_categories
      WHERE tenant_id = ?
      ORDER BY display_order ASC, name ASC`,
    [tenantId],
  );
}

async function createCategory({ tenantId, name, description, displayOrder }) {
  const categoryId = generateId();
  await db.query(
    `INSERT INTO service_categories (category_id, tenant_id, name, description, display_order)
     VALUES (?, ?, ?, ?, ?)`,
    [categoryId, tenantId, name, description ?? null, displayOrder ?? 0],
  );
  enqueueWrite({
    collection: "service_categories",
    operation: "INSERT",
    payload: { category_id: categoryId, tenant_id: tenantId, name },
    primaryKey: categoryId,
    tenantId,
  });
  return categoryId;
}

module.exports = {
  findById,
  findByTenant,
  findByBranch,
  findAssignedBranches,
  create,
  update,
  assignToBranch,
  removeFromBranch,
  findCategories,
  createCategory,
};
