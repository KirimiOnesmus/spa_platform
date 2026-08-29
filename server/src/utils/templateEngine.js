'use strict';

const db     = require('../config/database');
const { TEMPLATE_VAR_PATTERN } = require('../config/notifications');
const logger = require('./logger');


async function renderTemplate({ tenantId, templateKey, channel, variables = {}, language = 'en' }) {

  const template = await db.queryOne(
    `SELECT subject, body FROM notification_templates
      WHERE template_key = ?
        AND channel      = ?
        AND is_active    = 1
        AND (
              (tenant_id = ? AND language = ?)
           OR (tenant_id = ? AND language = 'en')
           OR (tenant_id IS NULL AND language = ?)
           OR (tenant_id IS NULL AND language = 'en')
        )
      ORDER BY
        CASE WHEN tenant_id = ? THEN 0 ELSE 1 END,
        CASE WHEN language  = ? THEN 0 ELSE 1 END
      LIMIT 1`,
    [templateKey, channel, tenantId, language, tenantId, language, tenantId, language],
  );

  if (!template) {
    logger.warn({ templateKey, channel, tenantId }, 'Notification template not found');
    throw Object.assign(
      new Error(`Template not found: ${templateKey} / ${channel}`),
      { code: 'TEMPLATE_NOT_FOUND' },
    );
  }

  const body    = interpolate(template.body, variables);
  const subject = template.subject ? interpolate(template.subject, variables) : null;

  return { subject, body };
}


function interpolate(templateStr, variables) {
  return templateStr.replace(TEMPLATE_VAR_PATTERN, (match, key) => {
    if (key in variables) {
      return variables[key] ?? '';
    }
    logger.warn({ key, templateStr: templateStr.substring(0, 50) }, 'Template variable not provided');
    return match; // leave placeholder intact
  });
}


function extractVariables(templateStr) {
  const vars = new Set();
  let match;
  const re = new RegExp(TEMPLATE_VAR_PATTERN.source, 'g');
  while ((match = re.exec(templateStr)) !== null) {
    vars.add(match[1]);
  }
  return [...vars];
}

module.exports = { renderTemplate, interpolate, extractVariables };
