'use strict';

require('dotenv').config();

function applyPostgresUrl(raw) {
  if (!raw) return;
  const url = new URL(raw);
  process.env.PGHOST = process.env.PGHOST || url.hostname;
  process.env.PGPORT = process.env.PGPORT || url.port || '5432';
  if (url.username) process.env.PGUSER = process.env.PGUSER || decodeURIComponent(url.username);
  if (url.password) process.env.PGPASSWORD = process.env.PGPASSWORD || decodeURIComponent(url.password);
  const database = url.pathname.replace(/^\//, '');
  if (database) process.env.PGDATABASE = process.env.PGDATABASE || database;
  if (url.searchParams.get('sslmode')) process.env.PGSSLMODE = process.env.PGSSLMODE || url.searchParams.get('sslmode');
}

function applyRedisUrl(raw) {
  if (!raw) return;
  const url = new URL(raw);
  process.env.REDIS_HOST = process.env.REDIS_HOST || url.hostname;
  process.env.REDIS_PORT = process.env.REDIS_PORT || url.port || '6379';
  if (url.password) process.env.REDIS_PASSWORD = process.env.REDIS_PASSWORD || decodeURIComponent(url.password);
  const databaseIndex = url.pathname.replace(/^\//, '');
  if (databaseIndex) process.env.REDIS_DB = process.env.REDIS_DB || databaseIndex;
  // Scheme always wins. TLS against a plaintext Redis port fails with
  // ERR_SSL_WRONG_VERSION_NUMBER (common when REDIS_TLS=true is left on
  // with a Render Internal redis:// URL).
  if (url.protocol === 'rediss:') process.env.REDIS_TLS = 'true';
  else if (url.protocol === 'redis:') process.env.REDIS_TLS = 'false';
}

applyPostgresUrl(process.env.DATABASE_URL || process.env.POSTGRES_URL);
applyRedisUrl(process.env.REDIS_URL);

const REQUIRED_VARS = [
  'PGHOST',
  'PGPORT',
  'PGDATABASE',
  'PGUSER',
  'STORE_SYNC_URI',
  'REDIS_HOST',
  'REDIS_PORT',
  'JWT_PRIVATE_KEY_BASE64',
  'JWT_PUBLIC_KEY_BASE64',
  'JWT_ISSUER',
  'JWT_AUDIENCE',
  'FIELD_ENCRYPTION_KEY',
  'TOTP_ISSUER',
];

function validateEnv() {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error('[FATAL] Missing required environment variables:');
    missing.forEach((key) => console.error(`  - ${key}`));
    console.error('Server will not start. Check your .env file.');
    process.exit(1);
  }

  // Validate FIELD_ENCRYPTION_KEY is exactly 64 hex chars (32 bytes)
  if (!/^[0-9a-fA-F]{64}$/.test(process.env.FIELD_ENCRYPTION_KEY)) {
    console.error(
      '[FATAL] FIELD_ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes).',
    );
    console.error('Generate with: openssl rand -hex 32');
    process.exit(1);
  }

  // Validate JWT keys are base64
  try {
    Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8');
    Buffer.from(process.env.JWT_PUBLIC_KEY_BASE64, 'base64').toString('utf8');
  } catch {
    console.error('[FATAL] JWT key environment variables are not valid base64.');
    process.exit(1);
  }
}

validateEnv();

const env = {
  node: {
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT, 10) || 3000,
    isDev: process.env.NODE_ENV === 'development',
    isProd: process.env.NODE_ENV === 'production',
    isTest: process.env.NODE_ENV === 'test',
  },

  postgres: {
    host: process.env.PGHOST,
    port: parseInt(process.env.PGPORT, 10) || 5432,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD || '',
    ssl: process.env.PGSSLMODE && process.env.PGSSLMODE !== 'disable'
      ? {
        ...(process.env.PGSSL_CA ? { ca: process.env.PGSSL_CA.replace(/\\n/g, '\n') } : {}),
        rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
      }
      : false,
    poolMin: parseInt(process.env.PG_POOL_MIN, 10) || 2,
    poolMax: parseInt(process.env.PG_POOL_MAX, 10) || 20,
    connectionTimeout: parseInt(process.env.PG_CONNECTION_TIMEOUT, 10) || 30000,
    idleTimeout: parseInt(process.env.PG_IDLE_TIMEOUT, 10) || 30000,
  },

  secondaryStore: {
    uri: process.env.STORE_SYNC_URI,
    connectTimeout: parseInt(process.env.STORE_SYNC_CONNECT_TIMEOUT, 10) || 10000,
  },

  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    db: parseInt(process.env.REDIS_DB, 10) || 0,
    password: process.env.REDIS_PASSWORD || undefined,
    tls: process.env.REDIS_TLS === 'true',
  },

  jwt: {
    privateKey: Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8'),
    publicKey: Buffer.from(process.env.JWT_PUBLIC_KEY_BASE64, 'base64').toString('utf8'),
    accessTokenExpiry: process.env.JWT_ACCESS_TOKEN_EXPIRY || '15m',
    refreshTokenExpiry: process.env.JWT_REFRESH_TOKEN_EXPIRY || '7d',
    issuer: process.env.JWT_ISSUER,
    audience: process.env.JWT_AUDIENCE,
  },

  encryption: {
    fieldKey: process.env.FIELD_ENCRYPTION_KEY,
  },

  totp: {
    issuer: process.env.TOTP_ISSUER || 'SPA Platform',
  },

  cors: {
    allowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => {
        const raw = o.trim().replace(/\/+$/, '');
        if (!raw) return null;
        try {
          return new URL(raw).origin;
        } catch {
          return raw;
        }
      })
      .filter(Boolean),
  },

  app: {
    // Where password reset links point. Falls back to the first allowed CORS origin so
    // a standard dev setup needs no extra configuration.
    portalBaseUrl: (
      process.env.PORTAL_BASE_URL ||
      (process.env.CORS_ALLOWED_ORIGINS || '').split(',')[0] ||
      ''
    )
      .trim()
      .replace(/\/$/, ''),
    passwordResetTtlMinutes: parseInt(process.env.PASSWORD_RESET_TTL_MINUTES, 10) || 30,
  },

  whatsapp: {
    verifyToken: process.env.META_WHATSAPP_VERIFY_TOKEN || '',
    graphVersion: process.env.META_WHATSAPP_GRAPH_VERSION || 'v21.0',
    phoneNumberId: process.env.META_WHATSAPP_PHONE_NUMBER_ID || '',
    accessToken: process.env.META_WHATSAPP_ACCESS_TOKEN || '',
    appSecret: process.env.META_WHATSAPP_APP_SECRET || '',
    wabaId: process.env.META_WHATSAPP_WABA_ID || '',
    displayNumber: process.env.META_WHATSAPP_DISPLAY_NUMBER || '',
    tenantId: process.env.META_WHATSAPP_TENANT_ID || '',
  },

  ai: require('./ai'),

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    authMaxRequests: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 10,
    authWindowMs: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 10) || 900000,
  },

  logging: {
    level: process.env.LOG_LEVEL || 'info',
    pretty: process.env.LOG_PRETTY === 'true',
  },

  seed: {
    adminName: process.env.SEED_ADMIN_NAME,
    adminEmail: process.env.SEED_ADMIN_EMAIL,
    adminPassword: process.env.SEED_ADMIN_PASSWORD,
  },
};

module.exports = env;
