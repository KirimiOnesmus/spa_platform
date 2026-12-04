'use strict';

const db = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');

async function findByTenant(tenantId, { published, search, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['r.tenant_id = ?'];
  const params = [tenantId];
  if (published === true || published === 'true') conditions.push('r.published_as_testimonial = 1');
  if (search) {
    conditions.push(`(ci.name ILIKE ? OR COALESCE(r.comment, '') ILIKE ? OR COALESCE(s.name, p.name, '') ILIKE ?)`);
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT r.rating_id, r.tenant_id, r.tenant_customer_id, r.rating_type, r.reference_id,
              r.score, r.comment, r.owner_response, r.owner_responded_at,
              r.published_as_testimonial, r.is_verified, r.created_at,
              ci.name AS customer_name,
              COALESCE(s.name, p.name) AS subject_name
         FROM ratings r
         JOIN tenant_customers tc ON tc.tenant_customer_id = r.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id = tc.customer_id
         LEFT JOIN services s ON r.rating_type = 'service' AND s.service_id = r.reference_id
         LEFT JOIN products p ON r.rating_type = 'product' AND p.product_id = r.reference_id
        ${where}
        ORDER BY r.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM ratings r JOIN tenant_customers tc ON tc.tenant_customer_id = r.tenant_customer_id JOIN customer_identities ci ON ci.customer_id = tc.customer_id LEFT JOIN services s ON r.rating_type = 'service' AND s.service_id = r.reference_id LEFT JOIN products p ON r.rating_type = 'product' AND p.product_id = r.reference_id ${where}`, params),
  ]);

  return { rows, total };
}

async function findById(ratingId, tenantId) {
  return db.queryOne(
    `SELECT r.*, ci.name AS customer_name, ci.phone AS customer_phone
       FROM ratings r
       JOIN tenant_customers tc ON tc.tenant_customer_id = r.tenant_customer_id
       JOIN customer_identities ci ON ci.customer_id = tc.customer_id
      WHERE r.rating_id = ? AND r.tenant_id = ?`,
    [ratingId, tenantId],
  );
}

async function respond(ratingId, tenantId, { ownerResponse, publishedAsTestimonial }) {
  const fields = [];
  const values = [];
  if (ownerResponse !== undefined) {
    fields.push('owner_response = ?', 'owner_responded_at = NOW()');
    values.push(ownerResponse);
  }
  if (publishedAsTestimonial !== undefined) {
    fields.push('published_as_testimonial = ?');
    values.push(publishedAsTestimonial ? 1 : 0);
  }
  if (!fields.length) return false;

  await db.query(
    `UPDATE ratings SET ${fields.join(', ')} WHERE rating_id = ? AND tenant_id = ?`,
    [...values, ratingId, tenantId],
  );

  enqueueWrite({
    collection: 'ratings',
    operation: 'UPDATE',
    payload: { rating_id: ratingId, tenant_id: tenantId, owner_response: ownerResponse, published_as_testimonial: publishedAsTestimonial },
    primaryKey: ratingId,
    tenantId,
  });
  return true;
}

module.exports = { findByTenant, findById, respond };
