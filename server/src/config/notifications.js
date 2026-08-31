'use strict';



const TEMPLATE_KEYS = Object.freeze({
  // Appointments
  APPOINTMENT_BOOKED:        'appointment.booked',
  APPOINTMENT_CONFIRMED:     'appointment.confirmed',
  APPOINTMENT_REMINDER_24H:  'appointment.reminder_24h',
  APPOINTMENT_REMINDER_1H:   'appointment.reminder_1h',
  APPOINTMENT_CANCELLED:     'appointment.cancelled',
  APPOINTMENT_COMPLETED:     'appointment.completed',
  APPOINTMENT_RESCHEDULED:   'appointment.rescheduled',
  APPOINTMENT_RATING_REQUEST:'appointment.rating_request',

  // Orders
  ORDER_PLACED:              'order.placed',
  ORDER_CONFIRMED:           'order.confirmed',
  ORDER_PREPARING:           'order.preparing',
  ORDER_READY:               'order.ready_for_pickup',
  ORDER_DISPATCHED:          'order.dispatched',
  ORDER_IN_TRANSIT:          'order.in_transit',
  ORDER_COMPLETED:           'order.completed',
  ORDER_CANCELLED:           'order.cancelled',

  // Packages
  PACKAGE_QUOTE_SENT:        'package.quote_sent',
  PACKAGE_CONFIRMED:         'package.confirmed',
  PACKAGE_REMINDER:          'package.reminder',

  // Customers
  CUSTOMER_REWARD:           'customer.reward',

  // Payments
  PAYMENT_RECEIVED:          'payment.received',
  PAYMENT_DEPOSIT_RECEIVED:  'payment.deposit_received',
  PAYMENT_REFUNDED:          'payment.refunded',

  // Auth
  OTP_LOGIN:                 'auth.otp_login',
  PASSWORD_RESET:            'auth.password_reset',
  WELCOME:                   'auth.welcome',

  // Inventory
  LOW_STOCK_ALERT:           'inventory.low_stock',
});

const CHANNELS = Object.freeze({
  SMS:       'sms',
  EMAIL:     'email',
  PUSH:      'push',
  WHATSAPP:  'whatsapp',
});

const RECIPIENT_TYPES = Object.freeze({
  CUSTOMER: 'customer',
  USER:     'user',
});

const NOTIFICATION_STATUS = Object.freeze({
  PENDING:   'pending',
  SENT:      'sent',
  FAILED:    'failed',
  CANCELLED: 'cancelled',
});

// Queue names for BullMQ
const QUEUES = Object.freeze({
  NOTIFICATIONS:  'notifications',
  REMINDERS:      'reminders',
});

// Reminder offsets in minutes before the event
const REMINDER_OFFSETS = Object.freeze({
  APPOINTMENT_24H: 24 * 60,
  APPOINTMENT_1H:  60,
  PACKAGE_24H:     24 * 60,
});

// Default SMS provider template variable pattern: {{variable}}
const TEMPLATE_VAR_PATTERN = /\{\{(\w+)\}\}/g;

module.exports = {
  TEMPLATE_KEYS,
  CHANNELS,
  RECIPIENT_TYPES,
  NOTIFICATION_STATUS,
  QUEUES,
  REMINDER_OFFSETS,
  TEMPLATE_VAR_PATTERN,
};
