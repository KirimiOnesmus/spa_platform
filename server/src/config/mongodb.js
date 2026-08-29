'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');


const fallbackEntrySchema = new mongoose.Schema(
  {
   
    targetTable: { type: String, required: true, index: true },

  
    operation: {
      type: String,
      enum: ['INSERT', 'UPDATE', 'DELETE'],
      required: true,
    },

    payload: { type: mongoose.Schema.Types.Mixed, required: true },

 
    tenantId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'reconciled', 'failed'],
      default: 'pending',
      index: true,
    },

   
    reconciliationError: { type: String, default: null },

   
    retryCount: { type: Number, default: 0 },

    reconciledAt: { type: Date, default: null },

    originalTimestamp: { type: Date, required: true },
  },
  {
    timestamps: true, 
    collection: 'fallback_journal',
  },
);

fallbackEntrySchema.index({ status: 1, createdAt: 1 });

fallbackEntrySchema.index(
  { reconciledAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30, partialFilterExpression: { status: 'reconciled' } },
);

const FallbackEntry = mongoose.model('FallbackEntry', fallbackEntrySchema);



let connected = false;
let connectionPromise = null;

async function connectMongoDB() {
  if (connected) return;
  if (connectionPromise) return connectionPromise;

  connectionPromise = mongoose
    .connect(env.mongodb.uri, {
      serverSelectionTimeoutMS: env.mongodb.connectTimeout,
      connectTimeoutMS: env.mongodb.connectTimeout,
      socketTimeoutMS: 45000,
      maxPoolSize: 5, // Small pool — fallback only
      minPoolSize: 1,
    })
    .then(() => {
      connected = true;
      connectionPromise = null;
      logger.warn('MongoDB fallback journal connected — MySQL must be unreachable');
    })
    .catch((err) => {
      connectionPromise = null;
      logger.error({ err }, 'MongoDB fallback connection failed');
      throw err;
    });

  return connectionPromise;
}

async function closeMongoDB() {
  if (connected) {
    await mongoose.disconnect();
    connected = false;
    logger.info('MongoDB fallback journal disconnected');
  }
}

function isConnected() {
  return connected && mongoose.connection.readyState === 1;
}

//  Journal Write API 

async function journalWrite({ targetTable, operation, payload, tenantId }) {
  if (!connected) {
    await connectMongoDB();
  }

  const entry = new FallbackEntry({
    targetTable,
    operation,
    payload,
    tenantId,
    originalTimestamp: new Date(),
    status: 'pending',
  });

  await entry.save();

  logger.warn(
    { targetTable, operation, tenantId, entryId: entry._id },
    'Write journaled to MongoDB fallback — MySQL was unreachable',
  );

  return entry._id;
}


async function getPendingEntries(limit = 100) {
  return FallbackEntry.find({ status: 'pending' })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
}


async function markReconciled(entryId) {
  await FallbackEntry.findByIdAndUpdate(entryId, {
    status: 'reconciled',
    reconciledAt: new Date(),
  });
}

async function markFailed(entryId, error, retryCount) {
  await FallbackEntry.findByIdAndUpdate(entryId, {
    status: 'failed',
    reconciliationError: error,
    retryCount,
  });
}


async function incrementRetry(entryId) {
  await FallbackEntry.findByIdAndUpdate(entryId, { $inc: { retryCount: 1 } });
}

module.exports = {
  connectMongoDB,
  closeMongoDB,
  isConnected,
  journalWrite,
  getPendingEntries,
  markReconciled,
  markFailed,
  incrementRetry,
  FallbackEntry,
};
