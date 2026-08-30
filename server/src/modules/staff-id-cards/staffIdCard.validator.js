'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { LIMITS, ID_CARD_STATUS } = require('../../config/constants');

const uuid = Joi.string().uuid({ version: 'uuidv4' });

const userParams = Joi.object({
  userId: schemas.uuidParam,
});

const issueCardBody = Joi.object({
  branchId: uuid.optional(),
});

const deactivateCardBody = Joi.object({
  // 'active' is excluded: reactivating a card is an issue operation, not a status flip.
  status: Joi.string().valid(
    ID_CARD_STATUS.INACTIVE,
    ID_CARD_STATUS.LOST,
    ID_CARD_STATUS.REPLACED,
  ).default(ID_CARD_STATUS.INACTIVE),
  reason: Joi.string().trim().max(255).optional(),
});

const listCardsQuery = schemas.paginationQuery.keys({
  branchId: uuid.optional(),
  status:   Joi.string().valid(...Object.values(ID_CARD_STATUS)).optional(),
  userId:   uuid.optional(),
});

module.exports = {
  userParams,
  issueCardBody,
  deactivateCardBody,
  listCardsQuery,
  LIMITS,
};
