'use strict';

const express        = require('express');
const helmet         = require('helmet');
const cors           = require('cors');
const { isAllowedOrigin } = require('./utils/corsOrigins');
const compression    = require('compression');
const crypto         = require('crypto');
const env            = require('./config/env');
const logger         = require('./utils/logger');
const { generalLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

// Routes — Phase 1
const authRoutes        = require('./modules/auth/auth.routes');
const tenantRoutes      = require('./modules/tenants/tenant.routes');
const branchRoutes      = require('./modules/branches/branch.routes');
const userRoutes        = require('./modules/users/user.routes');
const platformRoutes    = require('./modules/platform/platform.routes');

// Routes — Phase 2
const serviceRoutes     = require('./modules/services/service.routes');
const appointmentRoutes = require('./modules/appointments/appointment.routes');
const customerRoutes    = require('./modules/customers/customer.routes');
const paymentRoutes     = require('./modules/payments/payment.routes');
const paymentWebhookRoutes = require('./modules/payments/webhook.routes');
const inventoryRoutes   = require('./modules/inventory/inventory.routes');
const orderRoutes       = require('./modules/orders/order.routes');
const publicRoutes      = require('./modules/public/public.routes');

// Routes — Phase 3
const pricingRoutes    = require('./modules/pricing/pricing.routes');
const promotionRoutes  = require('./modules/promotions/promotion.routes');
const packageRoutes    = require('./modules/packages/package.routes');
const catalogueRoutes  = require('./modules/catalogue/catalogue.routes');
const ratingRoutes     = require('./modules/ratings/rating.routes');

// Routes — Phase 4
const notificationRoutes  = require('./modules/notifications/notification.routes');

// Routes — Phase 5
const reportRoutes        = require('./modules/reports/report.routes');

const staffIdCardRoutes   = require('./modules/staff-id-cards/staffIdCard.routes');
const deviceRoutes        = require('./modules/devices/device.routes');
const attendanceRoutes    = require('./modules/attendance/attendance.routes');
const integrationRoutes   = require('./modules/integrations/integration.routes');
const staffingRoutes     = require('./modules/staffing/staffing.routes');
const bookingHoldRoutes  = require('./modules/booking-holds/bookingHold.routes');
const conversationRoutes = require('./modules/conversations/conversation.routes');
const whatsappWebhookRoutes = require('./modules/whatsapp/whatsapp.webhook');
const aiRoutes = require('./modules/ai/ai.routes');
const { apiClientRequestLog } = require('./middleware/apiClientRequestLog');

function createApp() {
  const app = express();


  app.set('trust proxy', 1);


  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.setHeader('X-Request-ID', req.id);
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc:     ["'none'"],
          scriptSrc:      ["'none'"],
          styleSrc:       ["'none'"],
          imgSrc:         ["'none'"],
          connectSrc:     ["'none'"],
          fontSrc:        ["'none'"],
          objectSrc:      ["'none'"],
          mediaSrc:       ["'none'"],
          frameSrc:       ["'none'"],
          frameAncestors: ["'none'"],
          formAction:     ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: true,
      crossOriginOpenerPolicy:   { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      dnsPrefetchControl:        { allow: false },
      frameguard:                { action: 'deny' },
      hidePoweredBy:             true,
      hsts: {
        maxAge:            31536000, // 1 year
        includeSubDomains: true,
        preload:           true,
      },
      ieNoOpen:           true,
      noSniff:            true,
      originAgentCluster: true,
      permittedCrossDomainPolicies: { permittedPolicies: 'none' },
      referrerPolicy:    { policy: 'strict-origin-when-cross-origin' },
      xssFilter:         true,
    }),
  );

  
  app.use(
    cors({
      async origin(origin, callback) {
        try {
          if (await isAllowedOrigin(origin)) {
            return callback(null, origin || true);
          }
          logger.warn({ origin }, 'CORS rejected origin');
          return callback(null, false);
        } catch (err) {
          return callback(err);
        }
      },
      methods:            ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders:     ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Device-Key', 'X-Device-Secret', 'X-Client-Key', 'X-Client-Secret', 'X-Chat-Token'],
      exposedHeaders:     ['X-Request-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
      credentials:        true,
      maxAge:             86400, // 24h preflight cache
    }),
  );


  app.use(
    express.json({
      limit:  '2mb',
      strict: true,
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(
    express.urlencoded({
      extended: false,
      limit:    '100kb',
    }),
  );

  app.use(compression());


  if (!env.node.isTest) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        logger.info(
          {
            requestId:  req.id,
            method:     req.method,
            path:       req.path,
            statusCode: res.statusCode,
            durationMs: Date.now() - start,
            ip:         req.ip,
            userId:     req.user?.userId,
            tenantId:   req.user?.tenantId,
          },
          'Request completed',
        );
      });
      next();
    });
  }


  // Provider callbacks are mounted ahead of the general limiter: Daraja retries from a
  // small pool of Safaricom IPs, and a dropped callback leaves a payment stuck as pending.
  app.use('/api/v1/webhooks/payments', paymentWebhookRoutes);
  app.use('/api/v1/webhooks/whatsapp', whatsappWebhookRoutes);

  app.use(generalLimiter);
  app.use(apiClientRequestLog);


  app.get('/health', (req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });


  app.use('/api/v1/auth',          authRoutes);
  app.use('/api/v1/platform',      platformRoutes);
  app.use('/api/v1/tenants',       tenantRoutes);
  app.use('/api/v1/branches',      branchRoutes);
  app.use('/api/v1/users',         userRoutes);


  app.use('/api/v1/services',      serviceRoutes);
  app.use('/api/v1/appointments',  appointmentRoutes);
  app.use('/api/v1/customers',     customerRoutes);
  app.use('/api/v1/payments',      paymentRoutes);
  app.use('/api/v1/inventory',     inventoryRoutes);
  app.use('/api/v1/orders',        orderRoutes);
  app.use('/api/v1/public',        publicRoutes);

  app.use('/api/v1/pricing',       pricingRoutes);
  app.use('/api/v1/promotions',    promotionRoutes);
  app.use('/api/v1/packages',      packageRoutes);
  app.use('/api/v1/catalogue',     catalogueRoutes);
  app.use('/api/v1/reviews',       ratingRoutes);

  app.use('/api/v1/notifications', notificationRoutes);


  app.use('/api/v1/reports',       reportRoutes);

  app.use('/api/v1/staff',         staffIdCardRoutes);
  app.use('/api/v1/staff-services', staffingRoutes.staffServices);
  app.use('/api/v1/staff-schedules', staffingRoutes.staffSchedules);
  app.use('/api/v1/staff-time-off', staffingRoutes.staffTimeOff);
  app.use('/api/v1/booking-holds', bookingHoldRoutes);
  app.use('/api/v1/conversations', conversationRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/devices',       deviceRoutes);
  app.use('/api/v1/attendance',    attendanceRoutes);
  app.use('/api/v1/integrations',  integrationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
