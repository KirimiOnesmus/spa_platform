'use strict';

/**
 * Normalise Kenyan mobiles (07 / 7 / 2547 / +2547) and keep other
 * international numbers in E.164. Returns null when the value is not a phone.
 */
function normalizePhone(raw) {
  if (raw === undefined || raw === null) return raw;
  const trimmed = String(raw).trim();
  if (!trimmed) return '';

  const plus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (/^0[17]\d{8}$/.test(digits)) return `+254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `+254${digits}`;
  if (/^254[17]\d{8}$/.test(digits)) return `+${digits}`;

  if (plus && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  if (!plus && digits.length >= 9 && digits.length <= 15) return `+${digits}`;
  return null;
}

function phoneSchema(Joi) {
  return Joi.string()
    .trim()
    .max(20)
    .custom((value, helpers) => {
      if (!value) return value;
      const normalised = normalizePhone(value);
      if (!normalised) return helpers.error('any.invalid');
      return normalised;
    })
    .messages({ 'any.invalid': 'Enter a valid phone such as 07xx or +2547xx' });
}

module.exports = { normalizePhone, phoneSchema };
