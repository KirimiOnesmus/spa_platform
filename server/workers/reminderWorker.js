'use strict';


require('dotenv').config();

const { Queue } = require('bullmq');
const db        = require('../src/config/database');
const { QUEUES, REMINDER_OFFSETS, TEMPLATE_KEYS } = require('../src/config/notifications');
const { queueNotification, queueCustomerNotification } = require('../src/utils/notificationService');
const holdService = require('../src/modules/booking-holds/bookingHold.service');
const reservationService = require('../src/modules/inventory/productReservation.service');
const shiftRepo = require('../src/repositories/shift.repository');
const { LIMITS } = require('../src/config/constants');
const logger    = require('../src/utils/logger');

const connection = {
  host:     process.env.REDIS_HOST     || '127.0.0.1',
  port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

const notificationQueue = new Queue(QUEUES.NOTIFICATIONS, { connection });

const POLL_INTERVAL_MS = 60_000; // 1 minute



async function processAppointmentReminders() {

  const due24h = await db.query(
    `SELECT a.appointment_id, a.tenant_id, a.tenant_customer_id,
            a.scheduled_date, a.scheduled_time,
            s.name AS service_name,
            b.name AS branch_name,
            u.name AS staff_name
       FROM appointments a
       JOIN services  s ON s.service_id = a.service_id
       JOIN branches  b ON b.branch_id  = a.branch_id
       LEFT JOIN users u ON u.user_id   = a.staff_id
      WHERE a.status IN ('scheduled','confirmed')
        AND a.reminder_sent = 0
        AND TIMESTAMP(a.scheduled_date, a.scheduled_time) BETWEEN
            DATE_ADD(NOW(), INTERVAL 23 HOUR) AND
            DATE_ADD(NOW(), INTERVAL 25 HOUR)`,
  );

  for (const appt of due24h) {
    try {
      const notificationId = await queueCustomerNotification({
        tenantId:      appt.tenant_id,
        recipientId:   appt.tenant_customer_id,
        templateKey:   TEMPLATE_KEYS.APPOINTMENT_REMINDER_24H,
        variables: {
          service_name:   appt.service_name,
          branch_name:    appt.branch_name,
          staff_name:     appt.staff_name ?? 'our team',
          scheduled_date: formatDate(appt.scheduled_date),
          scheduled_time: formatTime(appt.scheduled_time),
        },
      });

      await notificationQueue.add('send', { notificationId });

      // Mark reminder as sent to prevent duplicates
      await db.query(
        'UPDATE appointments SET reminder_sent = 1 WHERE appointment_id = ?',
        [appt.appointment_id],
      );

      logger.info({ appointmentId: appt.appointment_id, notificationId }, '24h reminder queued');
    } catch (err) {
      logger.error({ err, appointmentId: appt.appointment_id }, 'Failed to queue 24h reminder');
    }
  }

  return due24h.length;
}


async function processScheduledNotifications() {
  const due = await db.query(
    `SELECT schedule_id, tenant_id, notification_type, channel,
            recipient_type, recipient_id, reference_type, reference_id
       FROM notification_schedules
      WHERE status     = 'pending'
        AND scheduled_at <= NOW()
      LIMIT 50`,
  );

  for (const schedule of due) {
    try {

      await db.query(
        `UPDATE notification_schedules SET status = 'sent' WHERE schedule_id = ?`,
        [schedule.schedule_id],
      );

      const notificationId = await queueNotification({
        tenantId:      schedule.tenant_id,
        recipientType: schedule.recipient_type,
        recipientId:   schedule.recipient_id,
        channel:       schedule.channel,
        templateKey:   schedule.notification_type,
        variables:     {},
      });

      await notificationQueue.add('send', { notificationId });

      await db.query(
        `UPDATE notification_schedules SET notification_id = ? WHERE schedule_id = ?`,
        [notificationId, schedule.schedule_id],
      );

      logger.info({ scheduleId: schedule.schedule_id, notificationId }, 'Scheduled notification queued');
    } catch (err) {
      await db.query(
        `UPDATE notification_schedules SET status = 'failed' WHERE schedule_id = ?`,
        [schedule.schedule_id],
      );
      logger.error({ err, scheduleId: schedule.schedule_id }, 'Scheduled notification failed');
    }
  }

  return due.length;
}


function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function formatTime(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  const ampm   = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${ampm}`;
}

let running = false;

async function poll() {
  if (running) return;
  running = true;

  try {
    const [reminderCount, scheduleCount, autoClosed, expiredHolds, expiredReservations] = await Promise.all([
      processAppointmentReminders(),
      processScheduledNotifications(),
      shiftRepo.autoCloseStaleShifts(LIMITS.SHIFT_MAX_DURATION_HOURS),
      holdService.expireDueHolds(),
      reservationService.expireDueReservations(),
    ]);

    if (reminderCount > 0 || scheduleCount > 0 || autoClosed > 0 || expiredHolds > 0 || expiredReservations > 0) {
      logger.info({ reminderCount, scheduleCount, autoClosed, expiredHolds, expiredReservations }, 'Reminder worker cycle complete');
    }
  } catch (err) {
    logger.error({ err }, 'Reminder worker poll error');
  } finally {
    running = false;
  }
}

async function start() {
  await db.checkConnection();
  logger.info({ pollIntervalMs: POLL_INTERVAL_MS }, 'Reminder worker started');


  await poll();


  const interval = setInterval(poll, POLL_INTERVAL_MS);

  async function shutdown(signal) {
    logger.info(`Reminder worker received ${signal} — shutting down`);
    clearInterval(interval);
    await notificationQueue.close();
    await db.closePool();
    logger.info('Reminder worker stopped');
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));
}

start().catch((err) => {
  logger.error({ err }, 'Reminder worker failed to start');
  process.exit(1);
});
