'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listProductsQuery = Joi.object({
    categoryId: Joi.string().uuid().optional(),
    sku:        Joi.string().trim().max(100).optional(),
    activeOnly: Joi.boolean().default(true),
    page:       Joi.number().integer().min(1).default(1),
    limit:      Joi.number().integer().min(1).max(100).default(20),
  });

const getProductParams = Joi.object({ productId: schemas.uuidParam });

const createProductBody = Joi.object({
    name:         Joi.string().trim().min(1).max(150).required(),
    sku:          Joi.string().trim().max(100).optional(),
    categoryId:   Joi.string().uuid().optional(),
    description:  Joi.string().trim().max(2000).optional(),
    unitPrice:    Joi.number().min(0).precision(2).required(),
    isSerialized: Joi.boolean().default(false),
  });

const updateProductParams = Joi.object({ productId: schemas.uuidParam });

const updateProductBody = Joi.object({
    name:        Joi.string().trim().min(1).max(150),
    sku:         Joi.string().trim().max(100),
    description: Joi.string().trim().max(2000),
    unitPrice:   Joi.number().min(0).precision(2),
    categoryId:  Joi.string().uuid().allow(null),
    isActive:    Joi.boolean(),
  }).min(1);

const adjustProductParams = Joi.object({ productId: schemas.uuidParam });

const adjustProductBody = Joi.object({
    movementType: Joi.string().valid('purchase','adjustment','write_off','return').required(),
    quantity:     Joi.number().integer().not(0).required(),
    branchId:     Joi.string().uuid().optional(),
    notes:        Joi.string().trim().max(500).optional(),
  });

const listMovementsQuery = Joi.object({
    productId:    Joi.string().uuid().optional(),
    branchId:     Joi.string().uuid().optional(),
    movementType: Joi.string().valid('purchase','sale','adjustment','transfer_in','transfer_out','return','write_off').optional(),
    page:         Joi.number().integer().min(1).default(1),
    limit:        Joi.number().integer().min(1).max(100).default(20),
  });

const listTransfersQuery = Joi.object({
    status: Joi.string().valid('draft','dispatched','partially_received','received','discrepancy_flagged','closed').optional(),
    page:   Joi.number().integer().min(1).default(1),
    limit:  Joi.number().integer().min(1).max(100).default(20),
  });

const getTransferParams = Joi.object({ transferId: schemas.uuidParam });

const createTransferBody = Joi.object({
    fromBranchId: Joi.string().uuid().required(),
    toBranchId:   Joi.string().uuid().required(),
    notes:        Joi.string().trim().max(1000).optional(),
    items:        Joi.array().items(Joi.object({
      productId: Joi.string().uuid().optional(),
      sku:       Joi.string().trim().min(1).max(80).optional(),
      quantity:  Joi.number().integer().min(1).required(),
    }).or('productId', 'sku')).min(1).required(),
  });

const updateTransferStatusParams = Joi.object({ transferId: schemas.uuidParam });

const updateTransferStatusBody = Joi.object({
    status: Joi.string().valid('dispatched','partially_received','received','discrepancy_flagged','closed').required(),
    receivedItems: Joi.when('status', {
      is: Joi.valid('received','partially_received'),
      then: Joi.array().items(Joi.object({
        itemId:           Joi.string().uuid().required(),
        quantityReceived: Joi.number().integer().min(0).required(),
      })).optional(),
    }),
  });

module.exports = {
  listProductsQuery,
  getProductParams,
  createProductBody,
  updateProductParams,
  updateProductBody,
  adjustProductParams,
  adjustProductBody,
  listMovementsQuery,
  listTransfersQuery,
  getTransferParams,
  createTransferBody,
  updateTransferStatusParams,
  updateTransferStatusBody,
};
