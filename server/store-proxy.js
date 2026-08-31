'use strict';

require('dotenv').config();

const http       = require('http');
const mongoose   = require('mongoose');
const { STORE_SYNC } = require('./src/config/constants');



const STORE_URI = (() => {
  const dedicated = process.env.STORE_SYNC_URI;
  const primary = process.env.MONGODB_URI;
  if (dedicated && !/user:password@/i.test(dedicated)) return dedicated;
  if (primary) return primary;
  return dedicated;
})();

if (!STORE_URI) {
  console.error('[store-proxy] STORE_SYNC_URI (or MONGODB_URI) is not configured. Exiting.');
  process.exit(1);
}

let storeReady = false;

mongoose
  .connect(STORE_URI, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS:         10000,
    socketTimeoutMS:          45000,
    maxPoolSize:              10,
    minPoolSize:              2,
  })
  .then(() => {
    storeReady = true;
    console.log('[store-proxy] Secondary store connected');
  })
  .catch((err) => {
    console.error('[store-proxy] Secondary store connection failed:', err.message);
    process.exit(1);
  });

mongoose.connection.on('disconnected', () => {
  storeReady = false;
  console.warn('[store-proxy] Secondary store disconnected');
});

mongoose.connection.on('reconnected', () => {
  storeReady = true;
  console.log('[store-proxy] Secondary store reconnected');
});


const collectionCache = new Map();

function getModel(collectionName) {
  if (collectionCache.has(collectionName)) {
    return collectionCache.get(collectionName);
  }


  const schema = new mongoose.Schema(
    { _data: mongoose.Schema.Types.Mixed },
    {
      strict:     false,
      collection: `store_mirror_${collectionName}`,
      timestamps: true,
    },
  );


  schema.index({ 'tenant_id': 1 });
  schema.index({ 'created_at': -1 });

  const model = mongoose.model(`Mirror_${collectionName}`, schema);
  collectionCache.set(collectionName, model);
  return model;
}


function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
      if (body.length > 1_048_576) { // 1MB guard
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}


function send(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type':   'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}


async function handleWrite(req, res) {
  const body = await parseBody(req);
  const { collection, operation, payload, primaryKey } = body;

  if (!collection || !operation || !payload) {
    return send(res, 400, { error: 'Missing required fields: collection, operation, payload' });
  }

  const Model = getModel(collection);

  switch (operation) {
    case 'INSERT': {
      const doc = new Model({ ...payload, _primaryKey: primaryKey });
      await doc.save();
      return send(res, 201, { ok: true, id: doc._id });
    }
    case 'UPDATE': {
      await Model.findOneAndUpdate(
        { _primaryKey: primaryKey },
        { $set: payload },
        { upsert: true, new: true },
      );
      return send(res, 200, { ok: true });
    }
    case 'DELETE': {
      await Model.deleteOne({ _primaryKey: primaryKey });
      return send(res, 200, { ok: true });
    }
    default:
      return send(res, 400, { error: `Unknown operation: ${operation}` });
  }
}

async function handleRead(req, res, urlParts) {
  const collection = urlParts[3];
  const url        = new URL(req.url, `http://${req.headers.host}`);
  const tenantId   = url.searchParams.get('tenantId');
  const page       = parseInt(url.searchParams.get('page') || '1', 10);
  const limit      = Math.min(parseInt(url.searchParams.get('limit') || '20', 10), 100);
  const skip       = (page - 1) * limit;

  if (!collection) {
    return send(res, 400, { error: 'Collection name required' });
  }

  const Model  = getModel(collection);
  const filter = tenantId ? { tenant_id: tenantId } : {};
  const [docs, total] = await Promise.all([
    Model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Model.countDocuments(filter),
  ]);

  return send(res, 200, {
    data:  docs,
    meta:  { total, page, limit, pages: Math.ceil(total / limit) },
  });
}

async function handleHealth(res) {
  send(res, 200, {
    status:     storeReady ? 'ok' : 'degraded',
    storeReady,
    timestamp:  new Date().toISOString(),
  });
}


const PROXY_SECRET = process.env.STORE_PROXY_SECRET;

if (!PROXY_SECRET) {
  console.error('[store-proxy] STORE_PROXY_SECRET is not configured. Exiting.');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {

  const secret = req.headers['x-proxy-token'];
  if (secret !== PROXY_SECRET) {
    return send(res, 401, { error: 'Unauthorized' });
  }

  const urlParts = req.url.split('/').filter(Boolean);

  try {
    if (!storeReady && urlParts[2] !== 'health') {
      return send(res, 503, { error: 'Secondary store unavailable' });
    }

    if (req.method === 'POST' && urlParts[2] === 'write') {
      return await handleWrite(req, res);
    }

    if (req.method === 'GET' && urlParts[2] === 'read') {
      return await handleRead(req, res, urlParts);
    }

    if (req.method === 'GET' && urlParts[2] === 'health') {
      return await handleHealth(res);
    }

    return send(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[store-proxy] Request error:', err.message);
    return send(res, 500, { error: 'Internal proxy error' });
  }
});


server.listen(STORE_SYNC.PROXY_PORT, STORE_SYNC.PROXY_HOST, () => {
  console.log(
    `[store-proxy] Listening on ${STORE_SYNC.PROXY_HOST}:${STORE_SYNC.PROXY_PORT}`,
  );
});


async function shutdown(signal) {
  console.log(`[store-proxy] ${signal} received — shutting down`);
  server.close(async () => {
    await mongoose.disconnect();
    console.log('[store-proxy] Shutdown complete');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
