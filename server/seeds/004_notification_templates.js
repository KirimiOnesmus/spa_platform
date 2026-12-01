'use strict';

/**
 * System Default Notification Templates
 *
 * These are platform-level templates (tenant_id IS NULL).
 * They serve as fallbacks when a tenant has not created
 * their own override for a given template_key + channel.
 *
 * Tenants can override any template via:
 *   POST /api/v1/notifications/templates
 *
 * SMS templates must be concise (≤160 chars per segment).
 * Email templates support HTML.
 */

require('dotenv').config();

const db           = require('../src/config/database');
const { generateId } = require('../src/utils/crypto');
const logger         = require('../src/utils/logger');

const SMS_TEMPLATES = [
  // ── Appointments ────────────────────────────────────────────────────────────
  {
    key:  'appointment.booked',
    body: 'Hi {{recipient_name}}, your {{service_name}} appointment at {{branch_name}} is booked for {{scheduled_date}} at {{scheduled_time}}. We look forward to seeing you!',
  },
  {
    key:  'appointment.confirmed',
    body: 'Hi {{recipient_name}}, your {{service_name}} appointment on {{scheduled_date}} at {{scheduled_time}} is confirmed at {{branch_name}}. See you then!',
  },
  {
    key:  'appointment.reminder_24h',
    body: 'Reminder: Your {{service_name}} appointment is tomorrow, {{scheduled_date}} at {{scheduled_time}} at {{branch_name}}. Reply STOP to opt out.',
  },
  {
    key:  'appointment.reminder_1h',
    body: 'Your {{service_name}} appointment at {{branch_name}} is in 1 hour ({{scheduled_time}}). Please arrive 5 minutes early.',
  },
  {
    key:  'appointment.cancelled',
    body: 'Hi {{recipient_name}}, your {{service_name}} appointment on {{scheduled_date}} at {{scheduled_time}} has been cancelled. Contact us to rebook.',
  },
  {
    key:  'appointment.completed',
    body: 'Thank you for visiting us, {{recipient_name}}! We hope you enjoyed your {{service_name}}. See you again soon.',
  },
  {
    key:  'appointment.rating_request',
    body: 'Hi {{recipient_name}}, how was your {{service_name}}? Rate your experience here: {{rating_link}} — takes 10 seconds!',
  },
  {
    key:  'appointment.rescheduled',
    body: 'Hi {{recipient_name}}, your appointment has been rescheduled to {{scheduled_date}} at {{scheduled_time}} at {{branch_name}}.',
  },

  // ── Orders ──────────────────────────────────────────────────────────────────
  {
    key:  'order.placed',
    body: 'Hi {{recipient_name}}, your order #{{order_id}} has been received at {{branch_name}}. Total: {{total_amount}}. We will update you on progress.',
  },
  {
    key:  'order.confirmed',
    body: 'Order #{{order_id}} confirmed! We are processing your order at {{branch_name}}.',
  },
  {
    key:  'order.preparing',
    body: 'Your order #{{order_id}} is being prepared at {{branch_name}}. We will notify you when it is ready.',
  },
  {
    key:  'order.ready_for_pickup',
    body: 'Your order #{{order_id}} is ready for pickup at {{branch_name}}. Please collect at your earliest convenience.',
  },
  {
    key:  'order.dispatched',
    body: 'Your order #{{order_id}} is on its way! Our delivery team is heading to you now.',
  },
  {
    key:  'order.completed',
    body: 'Order #{{order_id}} complete! Thank you for shopping with us, {{recipient_name}}.',
  },
  {
    key:  'order.cancelled',
    body: 'Your order #{{order_id}} at {{branch_name}} has been cancelled. Contact us if you need assistance.',
  },

  // ── Payments ─────────────────────────────────────────────────────────────────
  {
    key:  'payment.received',
    body: 'Payment received: {{amount}} via {{payment_method}}. Receipt: {{receipt_number}}. Ref: {{reference}}. Thank you, {{recipient_name}}!',
  },
  {
    key:  'payment.deposit_received',
    body: 'Deposit of {{amount}} received via {{payment_method}}. Receipt: {{receipt_number}}. Ref: {{reference}}. Your booking is secured!',
  },
  {
    key:  'payment.refunded',
    body: 'A refund of {{amount}} has been processed to your {{payment_method}}. Please allow 3-5 business days.',
  },

  // ── Packages ─────────────────────────────────────────────────────────────────
  {
    key:  'package.quote_sent',
    body: 'Hi {{recipient_name}}, your package quote for "{{inquiry_title}}" is ready. Total: {{quoted_price}}. View here: {{view_link}}',
  },
  {
    key:  'package.confirmed',
    body: 'Your package "{{inquiry_title}}" is confirmed for {{scheduled_date}} at {{scheduled_time}}. We look forward to it!',
  },
  {
    key:  'package.reminder',
    body: 'Reminder: Your package appointment "{{inquiry_title}}" is tomorrow, {{scheduled_date}} at {{scheduled_time}} at {{branch_name}}.',
  },

  // ── Inventory ────────────────────────────────────────────────────────────────
  {
    key:  'inventory.low_stock',
    body: 'Low stock alert: {{product_name}} (SKU: {{sku}}) has {{quantity}} units remaining (threshold: {{threshold}}). Please reorder.',
  },

  // ── Auth ─────────────────────────────────────────────────────────────────────
  {
    key:  'auth.password_reset',
    body: 'Your password reset link: {{reset_link}} — expires in 1 hour. If you did not request this, ignore this message.',
  },
  {
    key:  'auth.welcome',
    body: 'Welcome to {{business_name}}, {{recipient_name}}! We are glad to have you. Book your first appointment at {{booking_link}}',
  },
];

const EMAIL_TEMPLATES = [
  {
    key:     'appointment.booked',
    subject: 'Appointment Confirmed — {{service_name}} on {{scheduled_date}}',
    body: `
<h2>Your appointment is booked!</h2>
<p>Hi {{recipient_name}},</p>
<p>Your <strong>{{service_name}}</strong> appointment has been booked successfully.</p>
<table>
  <tr><td><strong>Date</strong></td><td>{{scheduled_date}}</td></tr>
  <tr><td><strong>Time</strong></td><td>{{scheduled_time}}</td></tr>
  <tr><td><strong>Location</strong></td><td>{{branch_name}}</td></tr>
  <tr><td><strong>Staff</strong></td><td>{{staff_name}}</td></tr>
  <tr><td><strong>Price</strong></td><td>{{price}}</td></tr>
</table>
<p>If you need to cancel or reschedule, please contact us at least 24 hours in advance.</p>
<p>See you soon!</p>
    `.trim(),
  },
  {
    key:     'appointment.cancelled',
    subject: 'Appointment Cancelled — {{service_name}}',
    body: `
<h2>Appointment Cancelled</h2>
<p>Hi {{recipient_name}},</p>
<p>Your <strong>{{service_name}}</strong> appointment on <strong>{{scheduled_date}}</strong> at <strong>{{scheduled_time}}</strong> has been cancelled.</p>
<p>We hope to see you again soon. Please contact us to rebook.</p>
    `.trim(),
  },
  {
    key:     'appointment.rating_request',
    subject: 'How was your {{service_name}}?',
    body: `
<h2>We would love your feedback!</h2>
<p>Hi {{recipient_name}},</p>
<p>Thank you for your recent <strong>{{service_name}}</strong> visit. How was your experience?</p>
<p><a href="{{rating_link}}" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">Rate Your Experience</a></p>
<p>It only takes 10 seconds and helps us serve you better.</p>
    `.trim(),
  },
  {
    key:     'payment.received',
    subject: 'Payment Received — {{amount}}',
    body: `
<h2>Payment Confirmed</h2>
<p>Hi {{recipient_name}},</p>
<p>We have received your payment of <strong>{{amount}}</strong> via {{payment_method}}.</p>
<p><strong>Reference:</strong> {{reference}}</p>
<p>Thank you for your business!</p>
    `.trim(),
  },
  {
    key:     'package.quote_sent',
    subject: 'Your Package Quote — {{inquiry_title}}',
    body: `
<h2>Your Package Quote is Ready</h2>
<p>Hi {{recipient_name}},</p>
<p>We have prepared a quote for your package request: <strong>{{inquiry_title}}</strong>.</p>
<p><strong>Quoted Price:</strong> {{quoted_price}}</p>
<p><a href="{{view_link}}" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">View Your Quote</a></p>
<p>This quote expires on {{expires_at}}.</p>
    `.trim(),
  },
  {
    key:     'inventory.low_stock',
    subject: 'Low Stock Alert — {{product_name}}',
    body: `
<h2>Low Stock Alert</h2>
<p><strong>{{product_name}}</strong> (SKU: {{sku}}) is running low.</p>
<ul>
  <li>Current stock: <strong>{{quantity}} units</strong></li>
  <li>Threshold: {{threshold}} units</li>
</ul>
<p>Please arrange a reorder to avoid stockouts.</p>
    `.trim(),
  },
];

async function seedTemplates() {
  logger.info('Seeding system notification templates...');
  await db.checkConnection();

  let smsCount   = 0;
  let emailCount = 0;

  for (const tmpl of SMS_TEMPLATES) {
    const existing = await db.queryOne(
      `SELECT template_id FROM notification_templates
        WHERE template_key = ? AND channel = 'sms' AND tenant_id IS NULL`,
      [tmpl.key],
    );

    if (!existing) {
      await db.query(
        `INSERT INTO notification_templates
           (template_id, tenant_id, template_key, channel, language, body, is_system, is_active)
         VALUES (?, NULL, ?, 'sms', 'en', ?, 1, 1)`,
        [generateId(), tmpl.key, tmpl.body],
      );
      smsCount++;
    }
  }

  for (const tmpl of EMAIL_TEMPLATES) {
    const existing = await db.queryOne(
      `SELECT template_id FROM notification_templates
        WHERE template_key = ? AND channel = 'email' AND tenant_id IS NULL`,
      [tmpl.key],
    );

    if (!existing) {
      await db.query(
        `INSERT INTO notification_templates
           (template_id, tenant_id, template_key, channel, language, subject, body, is_system, is_active)
         VALUES (?, NULL, ?, 'email', 'en', ?, ?, 1, 1)`,
        [generateId(), tmpl.key, tmpl.subject, tmpl.body],
      );
      emailCount++;
    }
  }

  logger.info({ smsCount, emailCount }, 'System notification templates seeded');
}

module.exports = { seedTemplates, SMS_TEMPLATES, EMAIL_TEMPLATES };

// Run directly if called as a script
if (require.main === module) {
  seedTemplates()
    .then(() => db.closePool())
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, 'Template seed failed');
      process.exit(1);
    });
}
