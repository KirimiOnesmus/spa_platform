'use strict';

const { validateActionToken, peekActionToken, consumeActionToken }  = require('../../utils/actionToken');
const appointmentRepo = require('../../repositories/appointment.repository');
const orderRepo       = require('../../repositories/order.repository');
const inventoryRepo   = require('../../repositories/inventory.repository');
const db              = require('../../config/database');
const { generateId }  = require('../../utils/crypto');
const { enqueueWrite } = require('../../utils/dualWrite');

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
      `SELECT branch_id, name, address, phone, email, timezone
         FROM branches
        WHERE tenant_id = ? AND is_active = 1 AND is_public = 1 AND location_type = 'branch'
        ORDER BY name ASC`,
      [tenant.tenant_id],
    ),
    db.query(
      `SELECT s.service_id, s.name, s.description, s.image_url, s.duration_minutes, s.base_price,
              sc.name AS category_name
         FROM services s
         LEFT JOIN service_categories sc ON sc.category_id = s.category_id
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
      `SELECT product_id, name, description, unit_price
         FROM products
        WHERE tenant_id = ? AND is_active = 1
        ORDER BY name ASC`,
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
      branches,
      services,
      packages,
      products,
      testimonials,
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
};
