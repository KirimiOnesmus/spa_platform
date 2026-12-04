'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listOrdersQuery = Joi.object({
    branchId:  Joi.string().uuid().optional(),
    status:    Joi.string().valid('pending_payment','confirmed','preparing','ready_for_pickup','ready_for_release','out_for_delivery','in_transit','completed','cancelled','refunded','returned').optional(),
    orderType: Joi.string().valid('retail','delivery').optional(),
    search:    Joi.string().trim().max(150).allow('').optional(),
    page:      Joi.number().integer().min(1).default(1),
    limit:     Joi.number().integer().min(1).max(100).default(20),
  });

const listOrderItemsQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(9).default(9),
});

const getOrderParams = Joi.object({ orderId: schemas.uuidParam });

const createOrderBody = Joi.object({
    branchId:        Joi.string().uuid().required(),
    customerPhone:   schemas.phone.required(),
    customerName:    Joi.string().trim().max(150).required(),
    customerEmail:   Joi.string().email().lowercase().trim().max(150).optional(),
    orderType:       Joi.string().valid('retail','delivery').default('retail'),
    deliveryAddress: Joi.when('orderType', { is: 'delivery', then: Joi.string().trim().max(500).required(), otherwise: Joi.optional() }),
    discountAmount:  Joi.number().min(0).precision(2).default(0),
    notes:           Joi.string().trim().max(2000).optional(),
    items:           Joi.array().items(Joi.object({
      productId: Joi.string().uuid().required(),
      quantity:  Joi.number().integer().min(1).required(),
      unitPrice: Joi.number().min(0).precision(2).required(),
    })).min(1).required(),
  });

const updateOrderStatusParams = Joi.object({ orderId: schemas.uuidParam });

const updateOrderStatusBody = Joi.object({
    status: Joi.string().valid('confirmed','preparing','ready_for_pickup','out_for_delivery','in_transit','completed','cancelled','returned').required(),
    reason: Joi.string().trim().max(500).optional(),
  });

const releaseOrderBody = Joi.object({
  dispatchUserId: Joi.string().uuid().required(),
});

const pickupScanBody = Joi.object({
  codes: Joi.array().items(Joi.string().trim().min(1).max(80)).min(1).required(),
});

const handoffBody = Joi.object({
  courierName: Joi.string().trim().min(2).max(150).required(),
  courierNotes: Joi.string().trim().max(1000).allow('', null).optional(),
});

module.exports = {
  listOrdersQuery,
  listOrderItemsQuery,
  getOrderParams,
  createOrderBody,
  updateOrderStatusParams,
  updateOrderStatusBody,
  releaseOrderBody,
  pickupScanBody,
  handoffBody,
};
