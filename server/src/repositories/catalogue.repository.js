'use strict';

const db = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId } = require('../utils/crypto');

async function findByTenant(tenantId, { activeOnly = true, branchIds, search, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['p.tenant_id = ?'];
  const params = [tenantId];
  if (activeOnly) conditions.push('p.is_active = 1');
  if (search) { conditions.push('(p.name ILIKE ? OR p.package_type ILIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  if (branchIds !== null && branchIds !== undefined) {
    if (!branchIds.length) {
      conditions.push('1 = 0');
    } else {
      conditions.push(`(p.branch_id IS NULL OR p.branch_id IN (${branchIds.map(() => '?').join(',')}))`);
      params.push(...branchIds);
    }
  }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT p.package_id, p.tenant_id, p.branch_id, p.name, p.package_type, p.description, p.image_url, p.price,
              p.duration_minutes, p.is_active, p.is_public, p.display_order, p.created_at, p.updated_at,
              b.name AS branch_name
         FROM catalogue_packages p
         LEFT JOIN branches b ON b.branch_id = p.branch_id
        ${where}
        ORDER BY p.display_order ASC, p.name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM catalogue_packages p ${where}`, params),
  ]);

  return { rows, total };
}

async function findById(packageId, tenantId) {
  const pkg = await db.queryOne(
    `SELECT * FROM catalogue_packages WHERE package_id = ? AND tenant_id = ?`,
    [packageId, tenantId],
  );
  if (!pkg) return null;
  const items = await db.query(
    `SELECT i.item_id, i.service_id, i.quantity, s.name AS service_name, s.duration_minutes, s.base_price
       FROM catalogue_package_items i
       JOIN services s ON s.service_id = i.service_id
      WHERE i.package_id = ?`,
    [packageId],
  );
  return { ...pkg, items };
}

async function create({ tenantId, branchId, name, packageType = 'other', description, imageUrl, price, durationMinutes, isPublic = true, displayOrder = 0, serviceIds = [] }) {
  const packageId = generateId();
  const payload = {
    package_id: packageId,
    tenant_id: tenantId,
    branch_id: branchId ?? null,
    name,
    package_type: packageType,
    description: description ?? null,
    image_url: imageUrl ?? null,
    price: price ?? 0,
    duration_minutes: durationMinutes ?? null,
    is_active: 1,
    is_public: isPublic ? 1 : 0,
    display_order: displayOrder,
  };

  await db.withTransaction(async (conn) => {
    await db.query(
      `INSERT INTO catalogue_packages
         (package_id, tenant_id, branch_id, name, package_type, description, image_url, price, duration_minutes, is_active, is_public, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [payload.package_id, payload.tenant_id, payload.branch_id, payload.name, payload.package_type,
       payload.description, payload.image_url, payload.price, payload.duration_minutes, payload.is_public, payload.display_order],
      conn,
    );
    for (const serviceId of serviceIds) {
      await db.query(
        `INSERT INTO catalogue_package_items (item_id, package_id, service_id, quantity) VALUES (?, ?, ?, 1)`,
        [generateId(), packageId, serviceId],
        conn,
      );
    }
  });

  enqueueWrite({ collection: 'catalogue_packages', operation: 'INSERT', payload, primaryKey: packageId, tenantId });
  return packageId;
}

async function update(packageId, tenantId, fields, serviceIds) {
  const allowed = ['name', 'package_type', 'description', 'image_url', 'price', 'duration_minutes', 'is_active', 'is_public', 'display_order', 'branch_id'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([k]) => `${k} = ?`);
  const values = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([, v]) => v);

  await db.withTransaction(async (conn) => {
    if (updates.length) {
      await db.query(
        `UPDATE catalogue_packages SET ${updates.join(', ')}, updated_at = NOW() WHERE package_id = ? AND tenant_id = ?`,
        [...values, packageId, tenantId],
        conn,
      );
    }
    if (serviceIds) {
      await db.query('DELETE FROM catalogue_package_items WHERE package_id = ?', [packageId], conn);
      for (const serviceId of serviceIds) {
        await db.query(
          `INSERT INTO catalogue_package_items (item_id, package_id, service_id, quantity) VALUES (?, ?, ?, 1)`,
          [generateId(), packageId, serviceId],
          conn,
        );
      }
    }
  });

  enqueueWrite({ collection: 'catalogue_packages', operation: 'UPDATE', payload: { package_id: packageId, tenant_id: tenantId, ...fields }, primaryKey: packageId, tenantId });
  return true;
}

async function deactivate(packageId, tenantId) {
  await db.query(
    `UPDATE catalogue_packages SET is_active = 0, updated_at = NOW() WHERE package_id = ? AND tenant_id = ?`,
    [packageId, tenantId],
  );
  enqueueWrite({ collection: 'catalogue_packages', operation: 'UPDATE', payload: { package_id: packageId, tenant_id: tenantId, is_active: 0 }, primaryKey: packageId, tenantId });
}

module.exports = { findByTenant, findById, create, update, deactivate };
