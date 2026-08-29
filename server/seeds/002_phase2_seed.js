'use strict';

/**
 * Phase 2 Development Seed
 *
 * Requires Phase 1 seed to have already run (tenants, branches, users must exist).
 *
 * Creates per tenant:
 *   - 3 service categories
 *   - 6 services (assigned to all branches)
 *   - 3 product categories
 *   - 5 products with inventory
 *   - 1 payment account (cash)
 *   - 2 sample customers
 *   - 2 sample appointments
 *
 * Usage: node seeds/002_phase2_seed.js
 */

require('dotenv').config();

const db           = require('../src/config/database');
const { generateId } = require('../src/utils/crypto');
const logger         = require('../src/utils/logger');

async function seed() {
  logger.info('Starting Phase 2 seed...');
  await db.checkConnection();

  const tenants = await db.query(
    `SELECT tenant_id, name FROM tenants WHERE status = 'active' ORDER BY created_at ASC`,
  );

  if (!tenants.length) {
    logger.error('No active tenants found. Run Phase 1 seed first.');
    process.exit(1);
  }

  for (const tenant of tenants) {
    logger.info({ tenant: tenant.name }, 'Seeding Phase 2 data...');

    const branches = await db.query(
      `SELECT branch_id, name FROM branches WHERE tenant_id = ? AND is_active = 1`,
      [tenant.tenant_id],
    );

    // ─── Service Categories ───────────────────────────────────────────────────
    const catIds = {};
    const categories = [
      { key: 'hair',  name: 'Hair Services',   order: 1 },
      { key: 'skin',  name: 'Skin & Facial',   order: 2 },
      { key: 'nails', name: 'Nail Services',   order: 3 },
    ];

    for (const cat of categories) {
      const id = generateId();
      catIds[cat.key] = id;
      await db.query(
        `INSERT IGNORE INTO service_categories (category_id, tenant_id, name, display_order)
         VALUES (?, ?, ?, ?)`,
        [id, tenant.tenant_id, cat.name, cat.order],
      );
    }

    // ─── Services ─────────────────────────────────────────────────────────────
    const services = [
      { name: 'Wash & Blow Dry',     categoryKey: 'hair',  duration: 60,  price: 1500, deposit: false },
      { name: 'Hair Relaxer',        categoryKey: 'hair',  duration: 120, price: 3500, deposit: true, depositAmt: 1000 },
      { name: 'Classic Facial',      categoryKey: 'skin',  duration: 60,  price: 2500, deposit: false },
      { name: 'Deep Cleansing Mask', categoryKey: 'skin',  duration: 90,  price: 3000, deposit: false },
      { name: 'Manicure',            categoryKey: 'nails', duration: 45,  price: 1200, deposit: false },
      { name: 'Gel Pedicure',        categoryKey: 'nails', duration: 60,  price: 1800, deposit: false },
    ];

    const serviceIds = [];
    for (const [i, svc] of services.entries()) {
      const serviceId = generateId();
      serviceIds.push(serviceId);
      await db.query(
        `INSERT IGNORE INTO services
           (service_id, tenant_id, category_id, name, duration_minutes, base_price,
            deposit_required, deposit_amount, display_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [serviceId, tenant.tenant_id, catIds[svc.categoryKey], svc.name,
         svc.duration, svc.price, svc.deposit ? 1 : 0, svc.depositAmt ?? null, i],
      );

      // Assign to all branches
      for (const branch of branches) {
        await db.query(
          `INSERT IGNORE INTO branch_services (branch_service_id, branch_id, tenant_id, service_id, is_available)
           VALUES (?, ?, ?, ?, 1)`,
          [generateId(), branch.branch_id, tenant.tenant_id, serviceId],
        );
      }
    }

    // ─── Product Categories ───────────────────────────────────────────────────
    const prodCatIds = {};
    const productCategories = [
      { key: 'haircare',  name: 'Hair Care Products' },
      { key: 'skincare',  name: 'Skin Care Products' },
      { key: 'nailcare',  name: 'Nail Care Products' },
    ];

    for (const cat of productCategories) {
      const id = generateId();
      prodCatIds[cat.key] = id;
      await db.query(
        `INSERT IGNORE INTO product_categories (category_id, tenant_id, name) VALUES (?, ?, ?)`,
        [id, tenant.tenant_id, cat.name],
      );
    }

    // ─── Products & Inventory ─────────────────────────────────────────────────
    const products = [
      { name: 'Argan Oil Shampoo 500ml',    sku: 'HAIR-001', cat: 'haircare',  price: 850,  qty: 50 },
      { name: 'Deep Conditioner 250ml',     sku: 'HAIR-002', cat: 'haircare',  price: 650,  qty: 40 },
      { name: 'Vitamin C Serum 30ml',       sku: 'SKIN-001', cat: 'skincare',  price: 2200, qty: 25 },
      { name: 'Moisturising Face Cream',    sku: 'SKIN-002', cat: 'skincare',  price: 1500, qty: 30 },
      { name: 'Gel Nail Polish Set (12pc)', sku: 'NAIL-001', cat: 'nailcare',  price: 3200, qty: 15 },
    ];

    for (const prod of products) {
      const productId   = generateId();
      const inventoryId = generateId();

      await db.query(
        `INSERT IGNORE INTO products
           (product_id, tenant_id, category_id, name, sku, unit_price, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [productId, tenant.tenant_id, prodCatIds[prod.cat], prod.name, prod.sku, prod.price],
      );

      await db.query(
        `INSERT IGNORE INTO inventory (inventory_id, tenant_id, product_id, quantity, low_stock_threshold)
         VALUES (?, ?, ?, ?, 5)`,
        [inventoryId, tenant.tenant_id, productId, prod.qty],
      );
    }

    // ─── Cash Payment Account ─────────────────────────────────────────────────
    const { encrypt } = require('../src/utils/crypto');
    const accountId = generateId();
    await db.query(
      `INSERT IGNORE INTO payment_accounts
         (account_id, tenant_id, provider, account_name, credentials_ref, is_active)
       VALUES (?, ?, 'cash', 'Cash Payments', ?, 1)`,
      [accountId, tenant.tenant_id, encrypt(JSON.stringify({ type: 'cash' }))],
    );

    // ─── Sample Customers ─────────────────────────────────────────────────────
    const firstBranch = branches[0];
    if (firstBranch) {
      const customers = [
        { name: 'Mary Njeri',   phone: '+254700100001', email: 'mary@example.co.ke' },
        { name: 'Susan Akinyi', phone: '+254700100002', email: null },
      ];

      const tenantCustomerIds = [];

      for (const cust of customers) {
        let identity = await db.queryOne('SELECT customer_id FROM customer_identities WHERE phone = ?', [cust.phone]);
        if (!identity) {
          const customerId = generateId();
          await db.query(
            `INSERT INTO customer_identities (customer_id, name, phone, email) VALUES (?, ?, ?, ?)`,
            [customerId, cust.name, cust.phone, cust.email],
          );
          identity = { customer_id: customerId };
        }

        let tc = await db.queryOne(
          'SELECT tenant_customer_id FROM tenant_customers WHERE tenant_id = ? AND customer_id = ?',
          [tenant.tenant_id, identity.customer_id],
        );
        if (!tc) {
          const tcId = generateId();
          await db.query(
            `INSERT INTO tenant_customers (tenant_customer_id, tenant_id, customer_id, first_visit_at)
             VALUES (?, ?, ?, NOW())`,
            [tcId, tenant.tenant_id, identity.customer_id],
          );
          tc = { tenant_customer_id: tcId };
        }
        tenantCustomerIds.push(tc.tenant_customer_id);
      }

      // ─── Sample Appointments ───────────────────────────────────────────────
      const tomorrowDate = new Date();
      tomorrowDate.setDate(tomorrowDate.getDate() + 1);
      const dateStr = tomorrowDate.toISOString().split('T')[0];

      for (const [i, tcId] of tenantCustomerIds.entries()) {
        await db.query(
          `INSERT IGNORE INTO appointments
             (appointment_id, tenant_id, branch_id, tenant_customer_id, service_id,
              status, scheduled_date, scheduled_time, duration_minutes, price, deposit_amount, deposit_paid)
           VALUES (?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?, 0, 0)`,
          [generateId(), tenant.tenant_id, firstBranch.branch_id, tcId,
           serviceIds[i] ?? serviceIds[0], dateStr, `1${i}:00:00`, 60, 1500],
        );
      }
    }

    logger.info({ tenant: tenant.name }, 'Phase 2 seed complete for tenant');
  }

  logger.info('Phase 2 seed complete for all tenants');
  await db.closePool();
  process.exit(0);
}

seed().catch((err) => {
  logger.error({ err }, 'Phase 2 seed failed');
  process.exit(1);
});
