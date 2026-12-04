"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId } = require("../utils/crypto");

async function findById(promotionId, tenantId) {
  const promo = await db.queryOne(
    "SELECT * FROM promotions WHERE promotion_id = ? AND tenant_id = ?",
    [promotionId, tenantId],
  );
  if (!promo) return null;

  const serviceRules = await db.query(
    `SELECT psr.service_id, s.name AS service_name
       FROM promotion_service_rules psr
       JOIN services s ON s.service_id = psr.service_id
      WHERE psr.promotion_id = ?`,
    [promotionId],
  );
  const productRules = await db.query(
    `SELECT ppr.product_id, p.name AS product_name
       FROM promotion_product_rules ppr JOIN products p ON p.product_id = ppr.product_id
      WHERE ppr.promotion_id = ?`, [promotionId],
  );

  return { ...promo, serviceRules, productRules };
}

async function findByTenant(
  tenantId,
  { activeOnly = false, search, page = 1, limit = 20 } = {},
) {
  const offset = (page - 1) * limit;
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];
  if (activeOnly) {
    conditions.push("is_active = 1");
    conditions.push("valid_to >= NOW()");
  }
  if (search) { conditions.push('(name ILIKE ? OR COALESCE(promo_code, \'\') ILIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT promotion_id, name, promo_code, discount_type, discount_value,
              min_order_amount, max_discount_cap, usage_limit, usage_count,
              applies_to, valid_from, valid_to, is_active, tenant_customer_id, created_at
         FROM promotions ${where}
        ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM promotions ${where}`, params),
  ]);

  return { rows, total };
}

async function findByCode(tenantId, promoCode) {
  return db.queryOne(
    `SELECT * FROM promotions
      WHERE tenant_id = ? AND promo_code = ? AND is_active = 1`,
    [tenantId, promoCode.toUpperCase().trim()],
  );
}

async function create({
  tenantId, ctxTenantId,
  branchId,
  tenantCustomerId,
  name,
  description,
  promoCode,
  discountType,
  discountValue,
  minOrderAmount,
  maxDiscountCap,
  usageLimit,
  perCustomerLimit,
  appliesTo,
  validFrom,
  validTo,
  serviceIds,
  productIds,
  createdBy,
}) {
  const promotionId = generateId();
  const resolvedTenantId = tenantId ?? ctxTenantId;
  const payload = {
    promotion_id: promotionId,
    tenant_id: resolvedTenantId,
    branch_id: branchId ?? null,
    tenant_customer_id: tenantCustomerId ?? null,
    name,
    description: description ?? null,
    promo_code: promoCode ? promoCode.toUpperCase().trim() : null,
    discount_type: discountType,
    discount_value: discountValue,
    min_order_amount: minOrderAmount ?? null,
    max_discount_cap: maxDiscountCap ?? null,
    usage_limit: usageLimit ?? null,
    per_customer_limit: perCustomerLimit ?? null,
    applies_to: appliesTo ?? "all",
    valid_from: validFrom,
    valid_to: validTo,
    is_active: 1,
    created_by: createdBy ?? null,
  };

  await db.withTransaction(async (conn) => {
    await db.query(
      `INSERT INTO promotions
         (promotion_id, tenant_id, branch_id, tenant_customer_id, name, description, promo_code,
          discount_type, discount_value, min_order_amount, max_discount_cap,
          usage_limit, per_customer_limit, applies_to, valid_from, valid_to, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.promotion_id,
        payload.tenant_id,
        payload.branch_id,
        payload.tenant_customer_id,
        payload.name,
        payload.description,
        payload.promo_code,
        payload.discount_type,
        payload.discount_value,
        payload.min_order_amount,
        payload.max_discount_cap,
        payload.usage_limit,
        payload.per_customer_limit,
        payload.applies_to,
        payload.valid_from,
        payload.valid_to,
        payload.created_by,
      ],
      conn,
    );

    if (serviceIds?.length) {
      for (const serviceId of serviceIds) {
        await db.query(
          `INSERT INTO promotion_service_rules (rule_id, promotion_id, service_id) VALUES (?, ?, ?)`,
          [generateId(), promotionId, serviceId],
          conn,
        );
      }
    }
    if (productIds?.length) {
      for (const productId of productIds) {
        await db.query('INSERT INTO promotion_product_rules (rule_id, promotion_id, product_id) VALUES (?, ?, ?)',
          [generateId(), promotionId, productId], conn);
      }
    }
  });

  enqueueWrite({
    collection: "promotions",
    operation: "INSERT",
    payload,
    primaryKey: promotionId,
    tenantId: resolvedTenantId,
  });
  return promotionId;
}

async function targetsBelongToTenant(tenantId, { serviceIds = [], productIds = [] }) {
  if (serviceIds.length) {
    const [{ count }] = await db.query('SELECT COUNT(*) AS count FROM services WHERE tenant_id = ? AND service_id = ANY(?::text[])', [tenantId, serviceIds]);
    if (Number(count) !== new Set(serviceIds).size) return false;
  }
  if (productIds.length) {
    const [{ count }] = await db.query('SELECT COUNT(*) AS count FROM products WHERE tenant_id = ? AND product_id = ANY(?::text[])', [tenantId, productIds]);
    if (Number(count) !== new Set(productIds).size) return false;
  }
  return true;
}

async function update(promotionId, tenantId, fields) {
  const allowed = [
    "name",
    "description",
    "discount_value",
    "min_order_amount",
    "max_discount_cap",
    "usage_limit",
    "per_customer_limit",
    "valid_from",
    "valid_to",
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
    `UPDATE promotions SET ${updates.join(", ")}, updated_at = NOW()
      WHERE promotion_id = ? AND tenant_id = ?`,
    [...values, promotionId, tenantId],
  );

  enqueueWrite({
    collection: "promotions",
    operation: "UPDATE",
    payload: { promotion_id: promotionId, tenant_id: tenantId, ...fields },
    primaryKey: promotionId,
    tenantId,
  });
  return true;
}

module.exports = { findById, findByTenant, findByCode, targetsBelongToTenant, create, update };
