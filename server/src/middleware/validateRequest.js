'use strict';

const Joi                = require('joi');
const { validationError } = require('../utils/response');
const { LIMITS }          = require('../config/constants');



const JOI_OPTIONS = {
  abortEarly:   false,  
  stripUnknown: true,   
  convert:      true,   
};


function validate(schemas) {
  return (req, res, next) => {
    const errors = [];

    for (const segment of ['body', 'params', 'query']) {
      if (!schemas[segment]) continue;

      const { error, value } = schemas[segment].validate(req[segment], JOI_OPTIONS);

      if (error) {
        errors.push(
          ...error.details.map((d) => ({
            field:   d.path.join('.'),
            message: d.message.replace(/['"]/g, ''),
          })),
        );
      } else {
        // Replace segment with sanitized, type-coerced value
        req[segment] = value;
      }
    }

    if (errors.length > 0) {
      return validationError(res, errors);
    }

    next();
  };
}


const uuidParam = Joi.string().uuid({ version: 'uuidv4' }).required();

const paginationQuery = Joi.object({
  page:  Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(LIMITS.PAGINATION_MAX_PAGE_SIZE)
             .default(LIMITS.PAGINATION_DEFAULT_SIZE),
});

const email = Joi.string()
  .email({ tlds: { allow: false } })
  .lowercase()
  .trim()
  .max(LIMITS.EMAIL_MAX_LENGTH);

const phone = Joi.string()
  .pattern(/^\+?[1-9]\d{6,14}$/)
  .trim()
  .max(LIMITS.PHONE_MAX_LENGTH)
  .messages({
    'string.pattern.base': 'Phone must be a valid international phone number',
  });

const password = Joi.string()
  .min(LIMITS.PASSWORD_MIN_LENGTH)
  .max(LIMITS.PASSWORD_MAX_LENGTH)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d])/)
  .messages({
    'string.pattern.base':
      'Password must contain uppercase, lowercase, number, and special character',
    'string.min': `Password must be at least ${LIMITS.PASSWORD_MIN_LENGTH} characters`,
  });

const name = Joi.string()
  .trim()
  .min(1)
  .max(LIMITS.NAME_MAX_LENGTH);

const slug = Joi.string()
  .lowercase()
  .trim()
  .pattern(/^[a-z0-9-]+$/)
  .min(2)
  .max(LIMITS.SLUG_MAX_LENGTH)
  .messages({
    'string.pattern.base': 'Slug may only contain lowercase letters, numbers, and hyphens',
  });

const totpCode = Joi.string()
  .pattern(/^\d{6}$/)
  .required()
  .messages({
    'string.pattern.base': 'TOTP code must be exactly 6 digits',
  });

module.exports = {
  validate,
  schemas: {
    uuidParam,
    paginationQuery,
    email,
    phone,
    password,
    name,
    slug,
    totpCode,
  },
};
