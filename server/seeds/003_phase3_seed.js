'use strict';

/**
 * Phase 3 Development Seed
 *
 * Requires Phase 1 and Phase 2 seeds to have already run.
 *
 * Creates per tenant:
 *   - 3 pricing rules (weekend surcharge, off-peak discount, peak hour)
 *   - 2 promotions (percentage + fixed discount with promo codes)
 *   - 1 sample package inquiry
 *
 * Usage: node seeds/003_phase3_seed.js
 */

require('dotenv').config();

const db           = require('../src/config/database');
const { generateId } = require('../src/utils/crypto');
const logger         = require('../src/utils/logger');

async function seed() {
  logger.info('Starting Phase 3 seed...');
  await db.checkConnection();

  const tenants = await db.query(
    `SELECT tenant_id, name FROM tenants WHERE status = 'active' ORDER BY created_at ASC`,
  );

  if (!tenants.length) {
    logger.error('No active tenants found. Run Phase 1 and Phase 2 seeds first.');
    process.exit(1);
  }

  for (const tenant of tenants) {
    logger.info({ tenant: tenant.name }, 'Seeding Phase 3 data...');

    const branches = await db.query(
      'SELECT branch_id FROM branches WHERE tenant_id = ? AND is_active = 1',
      [tenant.tenant_id],
    );

    const services = await db.query(
      'SELECT service_id, name FROM services WHERE tenant_id = ? AND is_active = 1 LIMIT 3',
      [tenant.tenant_id],
    );

    // ─── Pricing Rules ────────────────────────────────────────────────────────

    const pricingRules = [
      {
        rule_name:        'Weekend Surcharge',
        rule_type:        'weekend',
        adjustment_type:  'percentage',
        adjustment_value: 15,
        day_of_week:      'saturday,sunday',
        priority:         10,
      },
      {
        rule_name:        'Off-Peak Discount',
        rule_type:        'off_peak',
        adjustment_type:  'percentage',
        adjustment_value: -10,
        day_of_week:      'monday,tuesday,wednesday',
        time_from:        '09:00:00',
        time_to:          '12:00:00',
        priority:         5,
      },
      {
        rule_name:        'Peak Hour Surcharge',
        rule_type:        'peak_hour',
        adjustment_type:  'percentage',
        adjustment_value: 20,
        day_of_week:      'friday',
        time_from:        '16:00:00',
        time_to:          '20:00:00',
        priority:         8,
      },
    ];

    for (const rule of pricingRules) {
      await db.query(
        `INSERT IGNORE INTO pricing_rules
           (rule_id, tenant_id, rule_name, rule_type, adjustment_type, adjustment_value,
            day_of_week, time_from, time_to, priority, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [generateId(), tenant.tenant_id, rule.rule_name, rule.rule_type,
         rule.adjustment_type, rule.adjustment_value,
         rule.day_of_week ?? null, rule.time_from ?? null, rule.time_to ?? null, rule.priority],
      );
    }

    // ─── Promotions ───────────────────────────────────────────────────────────

    const now  = new Date();
    const end  = new Date(now.getFullYear() + 1, 11, 31);
    const endStr = end.toISOString().slice(0, 19).replace('T', ' ');
    const nowStr = now.toISOString().slice(0, 19).replace('T', ' ');

    const promotions = [
      {
        name:           'Welcome Discount',
        promo_code:     'WELCOME20',
        discount_type:  'percentage',
        discount_value: 20,
        max_discount_cap: 500,
        per_customer_limit: 1,
        applies_to:     'all',
        description:    '20% off your first visit, up to KES 500',
      },
      {
        name:           'Flat KES 200 Off',
        promo_code:     'SAVE200',
        discount_type:  'fixed',
        discount_value: 200,
        min_order_amount: 1000,
        applies_to:     'all',
        description:    'KES 200 off orders above KES 1,000',
      },
    ];

    for (const promo of promotions) {
      await db.query(
        `INSERT IGNORE INTO promotions
           (promotion_id, tenant_id, name, description, promo_code, discount_type,
            discount_value, min_order_amount, max_discount_cap, per_customer_limit,
            applies_to, valid_from, valid_to, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [generateId(), tenant.tenant_id, promo.name, promo.description ?? null,
         promo.promo_code, promo.discount_type, promo.discount_value,
         promo.min_order_amount ?? null, promo.max_discount_cap ?? null,
         promo.per_customer_limit ?? null, promo.applies_to, nowStr, endStr],
      );
    }

    // ─── Sample Package Inquiry ───────────────────────────────────────────────

    const firstBranch   = branches[0];
    const sampleCustomer = await db.queryOne(
      `SELECT tc.tenant_customer_id FROM tenant_customers tc WHERE tc.tenant_id = ? LIMIT 1`,
      [tenant.tenant_id],
    );

    if (firstBranch && sampleCustomer && services.length) {
      const inquiryId = generateId();

      await db.query(
        `INSERT IGNORE INTO package_inquiries
           (inquiry_id, tenant_id, branch_id, tenant_customer_id, title, description, status)
         VALUES (?, ?, ?, ?, 'Bridal Package Inquiry', 'Looking for a complete bridal package including hair, skin, and nails', 'pending')`,
        [inquiryId, tenant.tenant_id, firstBranch.branch_id, sampleCustomer.tenant_customer_id],
      );

      for (const svc of services.slice(0, 2)) {
        await db.query(
          `INSERT IGNORE INTO package_inquiry_services (item_id, inquiry_id, service_id, quantity)
           VALUES (?, ?, ?, 1)`,
          [generateId(), inquiryId, svc.service_id],
        );
      }
    }

    logger.info({ tenant: tenant.name }, 'Phase 3 seed complete');
  }

  logger.info('Phase 3 seed finished for all tenants');
  await db.closePool();
  process.exit(0);
}

seed().catch((err) => {
  logger.error({ err }, 'Phase 3 seed failed');
  process.exit(1);
});
