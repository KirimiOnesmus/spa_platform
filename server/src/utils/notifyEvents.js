'use strict';



const { Queue }    = require('bullmq');
const { queueNotification } = require('./notificationService');
const { generateActionToken } = require('./actionToken');
const { QUEUES, CHANNELS, TEMPLATE_KEYS } = require('../config/notifications');
const logger       = require('./logger');

let notificationQueue = null;

function getQueue() {
  if (notificationQueue) return notificationQueue;
  notificationQueue = new Queue(QUEUES.NOTIFICATIONS, {
    connection: {
      host:     process.env.REDIS_HOST || '127.0.0.1',
      port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
    },
    defaultJobOptions: {
      attempts:         5,
      backoff:          { type: 'custom' },
      removeOnComplete: { count: 500 },
      removeOnFail:     { count: 200 },
    },
  });
  return notificationQueue;
}

async function enqueue(notificationId) {
  const q = getQueue();
  await q.add('send', { notificationId });
}


async function onAppointmentBooked(appt, tenantId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   appt.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.APPOINTMENT_BOOKED,
      variables: {
        service_name:   appt.serviceName,
        branch_name:    appt.branchName,
        staff_name:     appt.staffName ?? 'our team',
        scheduled_date: appt.scheduledDate,
        scheduled_time: appt.scheduledTime,
        price:          `KES ${Number(appt.price).toLocaleString()}`,
      },
    });
    await enqueue(id);
    logger.debug({ appointmentId: appt.appointmentId }, 'Appointment booked notification queued');
  } catch (err) {
    logger.error({ err, appointmentId: appt.appointmentId }, 'Failed to queue appointment booked notification');
  }
}

async function onAppointmentConfirmed(appt, tenantId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   appt.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.APPOINTMENT_CONFIRMED,
      variables: {
        service_name:   appt.serviceName,
        branch_name:    appt.branchName,
        scheduled_date: appt.scheduledDate,
        scheduled_time: appt.scheduledTime,
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue appointment confirmed notification');
  }
}

async function onAppointmentCancelled(appt, tenantId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   appt.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.APPOINTMENT_CANCELLED,
      variables: {
        service_name:   appt.serviceName,
        scheduled_date: appt.scheduledDate,
        scheduled_time: appt.scheduledTime,
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue appointment cancelled notification');
  }
}

async function onAppointmentCompleted(appt, tenantId) {
  try {
  
    const ratingToken = await generateActionToken({
      tenantId,
      tenantCustomerId: appt.tenantCustomerId,
      actionType:       'service_rating',
      referenceType:    'appointment',
      referenceId:      appt.appointmentId,
    });

    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   appt.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.APPOINTMENT_RATING_REQUEST,
      variables: {
        service_name: appt.serviceName,
        rating_link:  `${process.env.APP_PUBLIC_URL ?? ''}/rate/${ratingToken}`,
      },
    });
    await enqueue(id);
    logger.debug({ appointmentId: appt.appointmentId }, 'Rating request queued');
  } catch (err) {
    logger.error({ err }, 'Failed to queue rating request notification');
  }
}


async function onOrderPlaced(order, tenantId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   order.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.ORDER_PLACED,
      variables: {
        order_id:      order.orderId.substring(0, 8).toUpperCase(),
        total_amount:  `KES ${Number(order.totalAmount).toLocaleString()}`,
        branch_name:   order.branchName,
        order_type:    order.orderType,
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue order placed notification');
  }
}

async function onOrderInTransit(order, tenantId) {
  try {
    const ratingToken = await generateActionToken({
      tenantId,
      tenantCustomerId: order.tenantCustomerId,
      actionType: 'product_rating',
      referenceType: 'order',
      referenceId: order.orderId,
    });
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId: order.tenantCustomerId,
      channel: CHANNELS.SMS,
      templateKey: TEMPLATE_KEYS.ORDER_IN_TRANSIT,
      variables: {
        order_id: order.orderId.substring(0, 8).toUpperCase(),
        courier: order.courierName ?? 'courier',
        rating_link: `${process.env.APP_PUBLIC_URL ?? ''}/rate/${ratingToken}`,
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue in-transit order notification');
  }
}

async function onOrderStatusChanged(order, newStatus, tenantId) {
  const templateMap = {
    confirmed:        TEMPLATE_KEYS.ORDER_CONFIRMED,
    preparing:        TEMPLATE_KEYS.ORDER_PREPARING,
    ready_for_pickup: TEMPLATE_KEYS.ORDER_READY,
    out_for_delivery: TEMPLATE_KEYS.ORDER_DISPATCHED,
    completed:        TEMPLATE_KEYS.ORDER_COMPLETED,
    cancelled:        TEMPLATE_KEYS.ORDER_CANCELLED,
  };

  const templateKey = templateMap[newStatus];
  if (!templateKey) return;

  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   order.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey,
      variables: {
        order_id:    order.orderId.substring(0, 8).toUpperCase(),
        branch_name: order.branchName,
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err, newStatus }, 'Failed to queue order status notification');
  }
}


async function onPaymentReceived(payment, tenantId) {
  try {
    const templateKey = payment.paymentPurpose === 'deposit'
      ? TEMPLATE_KEYS.PAYMENT_DEPOSIT_RECEIVED
      : TEMPLATE_KEYS.PAYMENT_RECEIVED;

    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   payment.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey,
      variables: {
        amount:         `KES ${Number(payment.amount).toLocaleString()}`,
        payment_method: payment.paymentMethod.toUpperCase(),
        reference:      payment.gatewayRef ?? payment.paymentId.substring(0, 8).toUpperCase(),
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue payment notification');
  }
}


async function onPackageQuoteSent(inquiry, viewToken, tenantId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'customer',
      recipientId:   inquiry.tenantCustomerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.PACKAGE_QUOTE_SENT,
      variables: {
        inquiry_title: inquiry.title,
        quoted_price:  `KES ${Number(inquiry.quotedPrice).toLocaleString()}`,
        view_link:     `${process.env.APP_PUBLIC_URL ?? ''}/package/${viewToken}`,
        expires_at:    inquiry.expiresAt ?? 'soon',
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue package quote notification');
  }
}


async function onLowStock(product, tenantId, managerId) {
  try {
    const id = await queueNotification({
      tenantId,
      recipientType: 'user',
      recipientId:   managerId,
      channel:       CHANNELS.SMS,
      templateKey:   TEMPLATE_KEYS.LOW_STOCK_ALERT,
      variables: {
        product_name: product.name,
        sku:          product.sku ?? 'N/A',
        quantity:     String(product.quantity),
        threshold:    String(product.low_stock_threshold),
      },
    });
    await enqueue(id);
  } catch (err) {
    logger.error({ err }, 'Failed to queue low stock notification');
  }
}

module.exports = {
  onAppointmentBooked,
  onAppointmentConfirmed,
  onAppointmentCancelled,
  onAppointmentCompleted,
  onOrderPlaced,
  onOrderInTransit,
  onOrderStatusChanged,
  onPaymentReceived,
  onPackageQuoteSent,
  onLowStock,
};
