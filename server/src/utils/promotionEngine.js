'use strict';

const db           = require('../config/database');
const { generateId } = require('./crypto');
const logger         = require('./logger');

async function validatePromoCode({ tenantId, promoCode, tenantCustomerId, amount, appliesTo }) {
  const promotion = await db.queryOne(
    `SELECT * FROM promotions
      WHERE tenant_id  = ?
        AND promo_code = ?
        AND is_active  = 1
        AND valid_from <= NOW()
        AND valid_to   >= NOW()`,
    [tenantId, promoCode.toUpperCase().trim()],
  );

  if (!promotion) {
    return { valid: false, reason: 'INVALID_CODE' };
  }

  if (promotion.tenant_customer_id && promotion.tenant_customer_id !== tenantCustomerId) {
    return { valid: false, reason: 'NOT_APPLICABLE' };
  }


  if (promotion.usage_limit !== null && promotion.usage_count >= promotion.usage_limit) {
    return { valid: false, reason: 'USAGE_LIMIT_REACHED' };
  }


  if (promotion.applies_to !== 'all' && promotion.applies_to !== appliesTo) {
    return { valid: false, reason: 'NOT_APPLICABLE' };
  }


  if (promotion.min_order_amount !== null && amount < parseFloat(promotion.min_order_amount)) {
    return {
      valid:  false,
      reason: 'BELOW_MINIMUM',
      minAmount: promotion.min_order_amount,
    };
  }


  if (promotion.per_customer_limit !== null) {
    const [{ customerUsage }] = await db.query(
      `SELECT COUNT(*) AS customerUsage FROM promotion_usage
        WHERE promotion_id = ? AND tenant_customer_id = ?`,
      [promotion.promotion_id, tenantCustomerId],
    );
    if (customerUsage >= promotion.per_customer_limit) {
      return { valid: false, reason: 'CUSTOMER_LIMIT_REACHED' };
    }
  }


  const discount = calculateDiscount(promotion, amount);

  return {
    valid: true,
    promotion: {
      promotionId:   promotion.promotion_id,
      name:          promotion.name,
      discountType:  promotion.discount_type,
      discountValue: promotion.discount_value,
    },
    discount,
  };
}


async function recordPromoUsage({ promotionId, tenantId, tenantCustomerId,
                                  referenceType, referenceId, discountApplied, conn }) {
  const usageId = generateId();

  await db.query(
    `INSERT INTO promotion_usage
       (usage_id, promotion_id, tenant_id, tenant_customer_id,
        reference_type, reference_id, discount_applied)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [usageId, promotionId, tenantId, tenantCustomerId, referenceType, referenceId, discountApplied],
    conn,
  );

 await db.query(
    'UPDATE promotions SET usage_count = usage_count + 1 WHERE promotion_id = ?',
    [promotionId],
    conn,
  );

  logger.info({ promotionId, tenantCustomerId, referenceId, discountApplied }, 'Promotion applied');

  return usageId;
}


function calculateDiscount(promotion, amount) {
  let discount = 0;

  switch (promotion.discount_type) {
    case 'percentage':
      discount = amount * (parseFloat(promotion.discount_value) / 100);
      break;
    case 'fixed':
      discount = parseFloat(promotion.discount_value);
      break;
    case 'free_service':
      
      discount = 0;
      break;
    default:
      discount = 0;
  }


  if (promotion.max_discount_cap !== null) {
    discount = Math.min(discount, parseFloat(promotion.max_discount_cap));
  }


  discount = Math.min(discount, amount);

  return parseFloat(discount.toFixed(2));
}


async function getPromotionStats(promotionId, tenantId) {
  const [promotion, usage] = await Promise.all([
    db.queryOne(
      'SELECT promotion_id, name, usage_limit, usage_count FROM promotions WHERE promotion_id = ? AND tenant_id = ?',
      [promotionId, tenantId],
    ),
    db.query(
      `SELECT pu.used_at, pu.discount_applied, pu.reference_type, pu.reference_id,
              ci.name AS customer_name, ci.phone AS customer_phone
         FROM promotion_usage pu
         JOIN tenant_customers tc    ON tc.tenant_customer_id = pu.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
        WHERE pu.promotion_id = ?
        ORDER BY pu.used_at DESC
        LIMIT 100`,
      [promotionId],
    ),
  ]);

  if (!promotion) return null;

  const totalDiscount = usage.reduce((sum, u) => sum + parseFloat(u.discount_applied), 0);

  return {
    ...promotion,
    totalDiscount:   parseFloat(totalDiscount.toFixed(2)),
    uniqueCustomers: new Set(usage.map(u => u.customer_phone)).size,
    recentUsage:     usage,
  };
}

module.exports = { validatePromoCode, recordPromoUsage, calculateDiscount, getPromotionStats };
