'use strict';

const { validateActionToken, peekActionToken, consumeActionToken, generateActionToken }  = require('../../utils/actionToken');
const appointmentRepo = require('../../repositories/appointment.repository');
const appointmentService = require('../appointments/appointment.service');
const orderRepo       = require('../../repositories/order.repository');
const inventoryRepo   = require('../../repositories/inventory.repository');
const tenantRepo      = require('../../repositories/tenant.repository');
const db              = require('../../config/database');
const { generateId }  = require('../../utils/crypto');
const { enqueueWrite } = require('../../utils/dualWrite');
const { listOpenSlots, listOpenSlotsForRange, listStaffForSlot, normalizeTime } = require('../../utils/availabilityEngine');
const { APPOINTMENT_SOURCE } = require('../../config/constants');
const { toPublicRef, parsePublicRef } = require('../../utils/bookingRef');
const { normalizePhone } = require('../../utils/phone');
const { parseOpeningHours, formatOpeningHoursLabel } = require('../../utils/openingHours');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function getBookingByToken(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const tokenRecord = await validateActionToken(ctxParams.token, 'booking_view');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_UNAUTHORIZED_1' };

  const appointment = await appointmentRepo.findById(tokenRecord.reference_id);
  if (!appointment) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };


  return { success: true, data: {
    appointmentId:  appointment.appointment_id,
    serviceName:    appointment.service_name,
    branchName:     appointment.branch_name,
    staffName:      appointment.staff_name,
    scheduledDate:  appointment.scheduled_date,
    scheduledTime:  appointment.scheduled_time,
    durationMinutes: appointment.duration_minutes,
    status:         appointment.status,
    price:          appointment.price,
    depositAmount:  appointment.deposit_amount,
    depositPaid:    !!appointment.deposit_paid,
    notes:          appointment.notes,
  } };
}

function publicBooking(appointment, token = null) {
  return {
    appointmentId: appointment.appointment_id,
    reference: toPublicRef(appointment.appointment_id),
    token,
    serviceName: appointment.service_name,
    branchName: appointment.branch_name,
    staffName: appointment.staff_name || null,
    scheduledDate: appointment.scheduled_date,
    scheduledTime: appointment.scheduled_time,
    durationMinutes: appointment.duration_minutes,
    status: appointment.status,
    price: appointment.price,
    depositAmount: appointment.deposit_amount,
    depositPaid: Boolean(appointment.deposit_paid),
  };
}

async function resolvePublicTenant(slug) {
  const tenant = await tenantRepo.findBySlug(slug);
  if (!tenant || !['active', 'trial'].includes(tenant.status)) {
    return { success: false, reason: 'PUBLIC_CATALOGUE_NOT_FOUND' };
  }
  return { success: true, tenant };
}

async function listPublicAvailability(ctx) {
  const resolved = await resolvePublicTenant(ctx.ctxParams.slug);
  if (!resolved.success) return resolved;
  const { branchId, serviceId, date, days } = ctx.ctxQuery;
  const span = Math.min(7, Math.max(1, Number(days) || 1));
  if (span > 1) {
    const range = await listOpenSlotsForRange({
      tenantId: resolved.tenant.tenant_id,
      branchId,
      serviceId,
      fromDate: date,
      days: span,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    });
    return {
      success: true,
      data: {
        date,
        branchId,
        serviceId,
        days: range.days,
      },
    };
  }
  const result = await listOpenSlots({
    tenantId: resolved.tenant.tenant_id,
    branchId,
    serviceId,
    date,
    bookingSource: APPOINTMENT_SOURCE.ONLINE,
  });
  if (!result.ok) {
    return {
      success: true,
      data: {
        date,
        branchId,
        serviceId,
        durationMinutes: result.durationMinutes,
        qualifiedCount: result.qualifiedCount || 0,
        reason: result.reason,
        slots: [],
      },
    };
  }
  return {
    success: true,
    data: {
      date,
      branchId,
      serviceId,
      durationMinutes: result.durationMinutes,
      qualifiedCount: result.qualifiedCount || 0,
      slots: result.slots,
    },
  };
}

async function createPublicBooking(ctx) {
  const resolved = await resolvePublicTenant(ctx.ctxParams.slug);
  if (!resolved.success) return resolved;
  const tenantId = resolved.tenant.tenant_id;
  const body = ctx.ctxBody;
  const scheduledTime = normalizeTime(body.scheduledTime);
  let staffId = body.staffId || null;

  if (!staffId) {
    const staff = await listStaffForSlot({
      tenantId,
      branchId: body.branchId,
      serviceId: body.serviceId,
      date: body.scheduledDate,
      time: scheduledTime,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    });
    staffId = staff.find((row) => row.isFree)?.userId || null;
  }
  if (!staffId) return { success: false, reason: 'STAFF_BUSY' };

  const created = await appointmentService.createAppointment({
    ctxTenantId: tenantId,
    ctxUserId: null,
    ctxUserBranches: null,
    ctxBody: {
      branchId: body.branchId,
      serviceId: body.serviceId,
      staffId,
      scheduledDate: body.scheduledDate,
      scheduledTime,
      customerPhone: body.customerPhone,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      notes: body.notes,
      bookingSource: APPOINTMENT_SOURCE.ONLINE,
    },
  });
  if (!created.success) return created;

  const appointment = await appointmentRepo.findById(created.data.appointmentId);
  const token = await generateActionToken({
    tenantId,
    tenantCustomerId: appointment.tenant_customer_id,
    actionType: 'booking_view',
    referenceType: 'appointment',
    referenceId: appointment.appointment_id,
  });
  return { success: true, data: publicBooking(appointment, token) };
}

function classifyLookupValue(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (value.includes('@')) return { kind: 'email', value: value.toLowerCase() };
  if (parsePublicRef(value)) return { kind: 'reference', value };
  if (normalizePhone(value)) return { kind: 'phone', value: normalizePhone(value) };
  return { kind: 'reference', value };
}

async function lookupPublicBooking(ctx) {
  const resolved = await resolvePublicTenant(ctx.ctxParams.slug);
  if (!resolved.success) return resolved;
  const tenantId = resolved.tenant.tenant_id;
  const body = ctx.ctxBody || {};
  const query = ctx.ctxQuery || {};
  let reference = '';
  let email = null;
  let phone = null;

  for (const extra of [body.contact, query.contact, body.phone, query.phone, body.email, query.email, body.reference, query.reference]) {
    const classified = classifyLookupValue(extra);
    if (!classified) continue;
    if (classified.kind === 'email' && !email) email = classified.value;
    if (classified.kind === 'phone' && !phone) phone = classified.value;
    if (classified.kind === 'reference' && !reference) reference = classified.value;
  }

  if (reference) {
    const appointment = /^[a-f0-9]{64}$/i.test(reference)
      ? null
      : await appointmentRepo.findByPublicRef(tenantId, reference);
    if (/^[a-f0-9]{64}$/i.test(reference)) {
      return getBookingByToken({ ctxParams: { token: reference } });
    }
    if (!appointment) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };
    if (phone && appointment.customer_phone && normalizePhone(appointment.customer_phone) !== phone) {
      return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };
    }
    if (email && appointment.customer_email && String(appointment.customer_email).toLowerCase() !== email) {
      return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };
    }
    return { success: true, data: publicBooking(appointment) };
  }

  if (!phone && !email) return { success: false, reason: 'PUBLIC_BOOKING_LOOKUP_REQUIRED' };

  const conditions = ['a.tenant_id = ?', "a.status NOT IN ('cancelled')"];
  const params = [tenantId];
  if (phone) {
    const tail = String(phone).replace(/\D/g, '').slice(-9);
    conditions.push('(ci.phone = ? OR RIGHT(REPLACE(REPLACE(ci.phone, "+", ""), " ", ""), 9) = ?)');
    params.push(phone, tail);
  }
  if (email) {
    conditions.push('LOWER(ci.email) = ?');
    params.push(email);
  }

  const rows = await db.query(
    `SELECT a.appointment_id
       FROM appointments a
       JOIN tenant_customers tc ON tc.tenant_customer_id = a.tenant_customer_id
       JOIN customer_identities ci ON ci.customer_id = tc.customer_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY a.scheduled_date DESC, a.scheduled_time DESC
      LIMIT 5`,
    params,
  );
  const bookings = [];
  for (const row of rows) {
    const appointment = await appointmentRepo.findById(row.appointment_id);
    if (appointment) bookings.push(publicBooking(appointment));
  }
  return { success: true, data: { bookings } };
}

async function getOrderByToken(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const tokenRecord = await validateActionToken(ctxParams.token, 'order_view');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_UNAUTHORIZED_1' };

  const order = await orderRepo.findById(tokenRecord.reference_id, tokenRecord.tenant_id);
  if (!order) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_NOTFOUND_2' };

  return { success: true, data: {
    orderId:        order.order_id,
    status:         order.status,
    orderType:      order.order_type,
    totalAmount:    order.total_amount,
    amountPaid:     order.amount_paid,
    branchName:     order.branch_name,
    deliveryAddress: order.delivery_address,
    createdAt:      order.created_at,
    items: order.items?.map(i => ({
      productName: i.product_name,
      quantity:    i.quantity,
      unitPrice:   i.unit_price,
      totalPrice:  i.total_price,
    })),
  } };
}

async function submitRating(ctx) {
  const { ctxParams, ctxBody } = ctx;
  const { score, comment } = ctxBody;

  let tokenRecord = await peekActionToken(ctxParams.token, 'service_rating');
  let ratingType  = 'service';

  if (!tokenRecord) {
    tokenRecord = await peekActionToken(ctxParams.token, 'product_rating');
    ratingType  = 'product';
  }

  if (!tokenRecord) return { success: false, reason: 'PUBLIC_SUBMITRATING_UNAUTHORIZED_1' };

  const existing = await db.queryOne(
    `SELECT rating_id FROM ratings
      WHERE tenant_customer_id = ? AND rating_type = ? AND reference_id = ?`,
    [tokenRecord.tenant_customer_id, ratingType, tokenRecord.reference_id],
  );

  if (existing) return { success: false, reason: 'PUBLIC_SUBMITRATING_CONFLICT_2' };

  const ratingId = generateId();
  const referenceId = ratingType === 'product'
    ? tokenRecord.reference_id
    : tokenRecord.reference_id;
  await db.query(
    `INSERT INTO ratings
       (rating_id, tenant_id, tenant_customer_id, rating_type, reference_id, score, comment, is_verified, token_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [ratingId, tokenRecord.tenant_id, tokenRecord.tenant_customer_id,
     ratingType, referenceId, score, comment ?? null, tokenRecord.token_id],
  );

  await consumeActionToken(tokenRecord.token_id);

  enqueueWrite({ collection: 'ratings', operation: 'INSERT',
    payload: { rating_id: ratingId, tenant_id: tokenRecord.tenant_id, rating_type: ratingType, score },
    primaryKey: ratingId, tenantId: tokenRecord.tenant_id });

  return { success: true, data: { ratingId, message: 'Thank you for your feedback!' } };
}

async function getRatingByToken(ctx) {
  const { token } = ctx.ctxParams;
  let record = await peekActionToken(token, 'service_rating');
  if (record) {
    const appointment = await appointmentRepo.findById(record.reference_id);
    if (!appointment) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };
    return {
      success: true,
      data: {
        kind: 'service',
        expiresAt: record.expires_at,
        appointmentId: appointment.appointment_id,
        serviceName: appointment.service_name,
        branchName: appointment.branch_name,
        staffName: appointment.staff_name,
        scheduledDate: appointment.scheduled_date,
      },
    };
  }

  record = await peekActionToken(token, 'product_rating');
  if (!record) return { success: false, reason: 'PUBLIC_SUBMITRATING_UNAUTHORIZED_1' };
  const order = await orderRepo.findById(record.reference_id, record.tenant_id);
  if (!order) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_NOTFOUND_2' };
  return {
    success: true,
    data: {
      kind: 'product',
      expiresAt: record.expires_at,
      orderId: order.order_id,
      status: order.status,
      courierName: order.courier_name,
      branchName: order.branch_name,
      items: (order.items || []).map((i) => ({
        productName: i.product_name,
        sku: i.sku,
        quantity: i.quantity,
      })),
    },
  };
}

async function confirmOrderReceipt(ctx) {
  const { token } = ctx.ctxParams;
  const { code, action, score, comment } = ctx.ctxBody;
  const record = await peekActionToken(token, 'product_rating');
  if (!record) return { success: false, reason: 'PUBLIC_SUBMITRATING_UNAUTHORIZED_1' };
  const order = await orderRepo.findById(record.reference_id, record.tenant_id);
  if (!order) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_NOTFOUND_2' };
  if (order.status !== 'in_transit') {
    return { success: false, reason: 'PUBLIC_ORDER_NOT_IN_TRANSIT' };
  }

  const match = (order.items || []).some((item) => {
    const sku = String(item.sku || '').trim().toLowerCase();
    const id = String(item.product_id || '').trim().toLowerCase();
    const scanned = String(code).trim().toLowerCase();
    return scanned && (scanned === sku || scanned === id);
  });
  if (!match) return { success: false, reason: 'PUBLIC_ORDER_CODE_MISMATCH' };

  const nextStatus = action === 'return' ? 'returned' : 'completed';
  await orderRepo.updateStatus(order.order_id, record.tenant_id, {
    status: nextStatus,
    reason: action === 'return' ? 'Customer return' : 'Customer scan confirmed',
    previousStatus: order.status,
  });

  if (action === 'return') {
    for (const item of order.items || []) {
      await inventoryRepo.adjustStock({
        tenantId: record.tenant_id,
        productId: item.product_id,
        branchId: order.branch_id,
        movementType: 'return',
        quantity: item.quantity,
        referenceType: 'order',
        referenceId: order.order_id,
      });
    }
  }

  if (score) {
    const ratingId = generateId();
    await db.query(
      `INSERT INTO ratings
         (rating_id, tenant_id, tenant_customer_id, rating_type, reference_id, score, comment, is_verified, token_id)
       VALUES (?, ?, ?, 'product', ?, ?, ?, 1, ?)`,
      [ratingId, record.tenant_id, record.tenant_customer_id, order.order_id, score, comment ?? null, record.token_id],
    );
  }

  await consumeActionToken(record.token_id);
  return { success: true, data: { orderId: order.order_id, status: nextStatus } };
}

async function getCatalogueBySlug(ctx) {
  const { slug } = ctx.ctxParams;
  const tenant = await db.queryOne(
    `SELECT tenant_id, name, slug, logo_path, primary_color, secondary_color, default_timezone, status
       FROM tenants WHERE slug = ? AND status IN ('active', 'trial')`,
    [slug],
  );
  if (!tenant) return { success: false, reason: 'PUBLIC_CATALOGUE_NOT_FOUND' };

  const [branches, services, packages, products, testimonials] = await Promise.all([
    db.query(
      `SELECT branch_id, name, location_type, address, town, phone, email,
              description, image_url, opening_hours, timezone
         FROM branches
        WHERE tenant_id = ? AND is_active = 1 AND is_public = 1
          AND location_type IN ('main', 'branch')
        ORDER BY (location_type = 'main') DESC, name ASC`,
      [tenant.tenant_id],
    ),
    db.query(
      `SELECT s.service_id, s.name, s.description, s.image_url, s.duration_minutes, s.base_price,
              s.base_price AS previous_price, promo.discount_value AS promotion_percent,
              CASE WHEN promo.discount_value IS NULL THEN s.base_price
                   ELSE ROUND(s.base_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price,
              sc.name AS category_name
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
        WHERE s.tenant_id = ? AND s.is_active = 1
        ORDER BY s.display_order ASC, s.name ASC`,
      [tenant.tenant_id],
    ),
    db.query(
      `SELECT package_id, name, package_type, description, image_url, price, duration_minutes, branch_id
         FROM catalogue_packages
        WHERE tenant_id = ? AND is_active = 1 AND is_public = 1
        ORDER BY display_order ASC, name ASC`,
      [tenant.tenant_id],
    ),
    db.query(
      `SELECT p.product_id, p.name, p.description, p.image_url, p.unit_price,
              pc.name AS category_name, COALESCE(i.quantity, 0) > 0 AS in_stock,
              p.unit_price AS previous_price, promo.discount_value AS promotion_percent,
              CASE WHEN promo.discount_value IS NULL THEN p.unit_price
                   ELSE ROUND(p.unit_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price
         FROM products p
         LEFT JOIN product_categories pc ON pc.category_id = p.category_id
         LEFT JOIN inventory i ON i.product_id = p.product_id AND i.tenant_id = p.tenant_id
         LEFT JOIN LATERAL (
           SELECT pr.discount_value FROM promotions pr
            WHERE pr.tenant_id = p.tenant_id AND pr.is_active = 1 AND pr.discount_type = 'percentage'
              AND pr.applies_to IN ('all','products') AND pr.branch_id IS NULL
              AND pr.valid_from <= CURRENT_TIMESTAMP AND pr.valid_to >= CURRENT_TIMESTAMP
              AND (NOT EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id)
                   OR EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id AND x.product_id = p.product_id))
            ORDER BY pr.discount_value DESC LIMIT 1
         ) promo ON (1 = 1)
        WHERE p.tenant_id = ? AND p.is_active = 1
        ORDER BY p.name ASC`,
      [tenant.tenant_id],
    ),
    db.query(
      `SELECT r.rating_id, r.score, r.comment, ci.name AS customer_name, r.created_at
         FROM ratings r
         JOIN tenant_customers tc ON tc.tenant_customer_id = r.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id = tc.customer_id
        WHERE r.tenant_id = ? AND r.published_as_testimonial = 1 AND r.score >= 4
        ORDER BY r.created_at DESC
        LIMIT 12`,
      [tenant.tenant_id],
    ),
  ]);

  if (products.length) {
    const imageRows = await db.query(`SELECT product_id, image_url FROM product_images WHERE tenant_id = ? AND product_id = ANY(?::text[]) ORDER BY display_order`,
      [tenant.tenant_id, products.map((product) => product.product_id)]);
    const imagesByProduct = new Map();
    for (const row of imageRows) imagesByProduct.set(row.product_id, [...(imagesByProduct.get(row.product_id) || []), row.image_url]);
    for (const product of products) product.images = imagesByProduct.get(product.product_id) || (product.image_url ? [product.image_url] : []);
  }

  const packageIds = packages.map((pkg) => pkg.package_id);
  let packageItems = [];
  if (packageIds.length) {
    packageItems = await db.query(
      `SELECT i.package_id, i.service_id, i.quantity, s.name AS service_name
         FROM catalogue_package_items i
         JOIN services s ON s.service_id = i.service_id
        WHERE i.package_id IN (${packageIds.map(() => '?').join(',')})
        ORDER BY s.name ASC`,
      packageIds,
    );
  }
  const itemsByPackage = new Map();
  for (const item of packageItems) {
    const list = itemsByPackage.get(item.package_id) || [];
    list.push({
      service_id: item.service_id,
      name: item.service_name,
      quantity: item.quantity,
    });
    itemsByPackage.set(item.package_id, list);
  }
  const packagesWithItems = packages.map((pkg) => {
    const items = itemsByPackage.get(pkg.package_id) || [];
    return {
      ...pkg,
      items,
      includes: items.map((item) => item.name),
    };
  });

  return {
    success: true,
    data: {
      tenant: {
        name: tenant.name,
        slug: tenant.slug,
        logoPath: tenant.logo_path,
        primaryColor: tenant.primary_color,
        secondaryColor: tenant.secondary_color,
        timezone: tenant.default_timezone,
      },
      branches: branches.map((branch) => ({
        branch_id: branch.branch_id,
        name: branch.name,
        location_type: branch.location_type,
        is_main: branch.location_type === 'main',
        address: branch.address,
        town: branch.town,
        phone: branch.phone,
        email: branch.email,
        description: branch.description,
        image_url: branch.image_url,
        timezone: branch.timezone,
        opening_hours: parseOpeningHours(branch.opening_hours),
        hours_label: formatOpeningHoursLabel(branch.opening_hours),
      })),
      services,
      packages: packagesWithItems,
      products,
      testimonials,
    },
  };
}

async function getCheckoutByToken(ctx) {
  const tokenRecord = await peekActionToken(ctx.ctxParams.token, 'checkout');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_CHECKOUT_UNAUTHORIZED' };
  if (tokenRecord.reference_type !== 'booking_hold') {
    return { success: false, reason: 'PUBLIC_CHECKOUT_UNSUPPORTED' };
  }

  const holdPayment = require('../payments/holdPayment.service');
  const quote = await holdPayment.quoteHold({
    ctxTenantId: tokenRecord.tenant_id,
    ctxUserBranches: null,
    ctxParams: { holdId: tokenRecord.reference_id },
  });
  if (!quote.success) return { success: false, reason: quote.reason || 'HOLD_NOT_ACTIVE' };

  const status = await holdPayment.getHoldPayment({
    ctxTenantId: tokenRecord.tenant_id,
    ctxUserBranches: null,
    ctxParams: { holdId: tokenRecord.reference_id },
  });
  const tenantRepo = require('../../repositories/tenant.repository');
  const tenant = await tenantRepo.findById(tokenRecord.tenant_id);
  const hold = status.data?.hold || {};
  const payment = status.data?.payment;
  return {
    success: true,
    data: {
      kind: 'booking_hold',
      holdId: tokenRecord.reference_id,
      salonName: tenant?.name || null,
      primaryColor: tenant?.primary_color || null,
      secondaryColor: tenant?.secondary_color || null,
      logoPath: tenant?.logo_path || null,
      serviceName: hold.service_name || null,
      branchName: hold.branch_name || null,
      staffName: hold.staff_name || null,
      scheduledDate: hold.scheduled_date || null,
      scheduledTime: hold.scheduled_time || null,
      amount: quote.data.amount,
      purpose: quote.data.purpose,
      expiresAt: quote.data.expiresAt,
      paymentStatus: payment?.status || 'none',
      confirmed: Boolean(status.data && (payment?.status === 'confirmed')),
      verified: Boolean(status.data?.live === false && hold.appointment_id),
    },
  };
}

async function startCheckoutPayment(ctx) {
  const tokenRecord = await peekActionToken(ctx.ctxParams.token, 'checkout');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_CHECKOUT_UNAUTHORIZED' };
  if (tokenRecord.reference_type !== 'booking_hold') {
    return { success: false, reason: 'PUBLIC_CHECKOUT_UNSUPPORTED' };
  }
  const holdPayment = require('../payments/holdPayment.service');
  return holdPayment.startHoldStk({
    ctxTenantId: tokenRecord.tenant_id,
    ctxUserBranches: null,
    ctxParams: { holdId: tokenRecord.reference_id },
    ctxBody: {
      phone: ctx.ctxBody.phone,
      customerName: ctx.ctxBody.customerName,
    },
  });
}

async function getCheckoutStatus(ctx) {
  const tokenRecord = await peekActionToken(ctx.ctxParams.token, 'checkout');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_CHECKOUT_UNAUTHORIZED' };
  const holdPayment = require('../payments/holdPayment.service');
  const status = await holdPayment.getHoldPayment({
    ctxTenantId: tokenRecord.tenant_id,
    ctxUserBranches: null,
    ctxParams: { holdId: tokenRecord.reference_id },
  });
  if (!status.success) return { success: false, reason: status.reason || 'HOLD_NOT_FOUND' };
  const hold = status.data.hold;
  const payment = status.data.payment;
  return {
    success: true,
    data: {
      holdId: hold.hold_id,
      holdStatus: hold.status,
      appointmentId: hold.appointment_id || null,
      paymentStatus: payment?.status || 'none',
      confirmed: payment?.status === 'confirmed',
      verified: Boolean(payment?.status === 'confirmed' && hold.appointment_id),
    },
  };
}

module.exports = {
  getBookingByToken,
  getOrderByToken,
  submitRating,
  getRatingByToken,
  confirmOrderReceipt,
  getCatalogueBySlug,
  listPublicAvailability,
  createPublicBooking,
  lookupPublicBooking,
  getCheckoutByToken,
  startCheckoutPayment,
  getCheckoutStatus,
};
