'use strict';

const db     = require('../config/database');
const logger = require('./logger');



const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];


async function resolvePrice({ tenantId, serviceId, branchId, date, time }) {

  const serviceData = await db.queryOne(
    `SELECT s.base_price, s.deposit_required, s.deposit_amount,
            bs.custom_price, bs.custom_duration
       FROM services s
       LEFT JOIN branch_services bs ON bs.service_id = s.service_id
                                   AND bs.branch_id  = ?
      WHERE s.service_id = ? AND s.tenant_id = ?`,
    [branchId, serviceId, tenantId],
  );

  if (!serviceData) {
    throw Object.assign(new Error('Service not found'), { statusCode: 404 });
  }

  const basePrice = parseFloat(serviceData.custom_price ?? serviceData.base_price);


  const rules = await db.query(
    `SELECT rule_id, rule_type, adjustment_type, adjustment_value,
            min_price, max_price, day_of_week,
            time_from, time_to, valid_from, valid_to, priority
       FROM pricing_rules
      WHERE tenant_id = ?
        AND is_active  = 1
        AND (service_id IS NULL OR service_id = ?)
        AND (branch_id  IS NULL OR branch_id  = ?)
        AND (valid_from IS NULL OR valid_from <= ?)
        AND (valid_to   IS NULL OR valid_to   >= ?)
      ORDER BY priority DESC, service_id DESC, branch_id DESC`,
    [tenantId, serviceId, branchId, date, date],
  );

  if (!rules.length) {
    return { effectivePrice: basePrice, basePrice, appliedRule: null };
  }


  const dateObj   = new Date(`${date}T${time}`);
  const dayName   = DAYS[dateObj.getDay()];
  const timeStr   = time.substring(0, 8); 

  for (const rule of rules) {
    if (!ruleApplies(rule, dayName, timeStr)) continue;

    const effectivePrice = applyAdjustment(basePrice, rule);

    logger.debug(
      { serviceId, branchId, ruleId: rule.rule_id, basePrice, effectivePrice },
      'Pricing rule applied',
    );

    return {
      effectivePrice: parseFloat(effectivePrice.toFixed(2)),
      basePrice,
      appliedRule: {
        ruleId:     rule.rule_id,
        ruleType:   rule.rule_type,
        adjustment: rule.adjustment_type,
        value:      rule.adjustment_value,
      },
    };
  }


  return { effectivePrice: basePrice, basePrice, appliedRule: null };
}

function ruleApplies(rule, dayName, timeStr) {

  if (rule.day_of_week) {
    const allowedDays = rule.day_of_week.split(',').map(d => d.trim().toLowerCase());
    if (!allowedDays.includes(dayName)) return false;
  }


  if (rule.time_from && rule.time_to) {
    if (timeStr < rule.time_from || timeStr > rule.time_to) return false;
  }

  return true;
}


function applyAdjustment(basePrice, rule) {
  let adjusted;

  switch (rule.adjustment_type) {
    case 'fixed':
      adjusted = basePrice + parseFloat(rule.adjustment_value);
      break;
    case 'percentage':
      adjusted = basePrice * (1 + parseFloat(rule.adjustment_value) / 100);
      break;
    case 'replace':
      adjusted = parseFloat(rule.adjustment_value);
      break;
    default:
      adjusted = basePrice;
  }


  if (rule.min_price !== null && adjusted < parseFloat(rule.min_price)) {
    adjusted = parseFloat(rule.min_price);
  }
  if (rule.max_price !== null && adjusted > parseFloat(rule.max_price)) {
    adjusted = parseFloat(rule.max_price);
  }

  return Math.max(0, adjusted);
}


async function resolvePriceBatch(items, tenantId) {
  return Promise.all(
    items.map(item => resolvePrice({ tenantId, ...item })),
  );
}


async function previewPrice({ tenantId, serviceId, branchId, date, time }) {
  const result = await resolvePrice({ tenantId, serviceId, branchId, date, time });
  return {
    basePrice:      result.basePrice,
    effectivePrice: result.effectivePrice,
    saving:         parseFloat((result.basePrice - result.effectivePrice).toFixed(2)),
    hasDiscount:    result.effectivePrice < result.basePrice,
    hasSurcharge:   result.effectivePrice > result.basePrice,
    appliedRule:    result.appliedRule,
  };
}

module.exports = { resolvePrice, resolvePriceBatch, previewPrice };
