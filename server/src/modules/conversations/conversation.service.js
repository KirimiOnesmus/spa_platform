'use strict';

const customerRepo = require('../../repositories/customer.repository');
const contactMethodRepo = require('../../repositories/contactMethod.repository');
const conversationRepo = require('../../repositories/conversation.repository');
const tenantSettingRepo = require('../../repositories/tenantSetting.repository');
const tenantRepo = require('../../repositories/tenant.repository');
const { encrypt, generateToken, hashToken } = require('../../utils/crypto');
const { normalizePhone } = require('../../utils/phone');
const whatsappProvider = require('../../utils/whatsappProvider');
const {
  cannedWelcome,
  cannedHandoffAck,
  wantsHumanHandoff,
  shouldAutoReply,
  extractWhatsAppMessages,
  whatsappDigits,
} = require('../../utils/conversationMath');
const {
  CONVERSATION_CHANNEL,
  CONVERSATION_MODE,
  CONVERSATION_STATUS,
  CONVERSATION_SENDER,
  AUDIT_ACTION,
  AI_WORKFLOW_STATE,
} = require('../../config/constants');
const env = require('../../config/env');
const aiConfig = require('../../config/ai');
const permissionService = require('../ai/permissionService');
const logger = require('../../utils/logger');
const { parseOrigin, invalidateWebsiteOriginCache } = require('../../utils/corsOrigins');
const orchestrator = require('../ai/orchestrator');
const handoffService = require('../ai/handoffService');

async function matchCustomer({ tenantId, phone, name, email }) {
  const normalised = normalizePhone(phone);
  if (!normalised) return null;
  const identity = await customerRepo.findOrCreateGlobalIdentity({
    name: name || 'Customer',
    phone: normalised,
    email: email || null,
  });
  const tc = await customerRepo.findOrCreateTenantCustomer({
    tenantId,
    customerId: identity.customer_id,
  });
  await contactMethodRepo.upsertFromIdentity({
    tenantId,
    tenantCustomerId: tc.tenant_customer_id,
    phone: normalised,
    email: email || identity.email,
  });
  return {
    tenantCustomerId: tc.tenant_customer_id,
    customerId: identity.customer_id,
    name: identity.name,
    phone: normalised,
    blocked: tc.status === 'blocked',
  };
}

async function findOrCreateThread({
  tenantId,
  channel,
  channelIdentifier,
  tenantCustomerId = null,
  displayName = null,
}) {
  const existing = await conversationRepo.findOpenByChannel(tenantId, channel, channelIdentifier);
  if (existing) {
    const fields = {};
    if (tenantCustomerId && !existing.tenant_customer_id) fields.tenant_customer_id = tenantCustomerId;
    if (displayName && displayName !== existing.display_name) fields.display_name = displayName;
    if (Object.keys(fields).length) {
      await conversationRepo.update(existing.conversation_id, tenantId, fields);
    }
    return { ...existing, ...fields };
  }
  const aiOn = aiConfig.enabled && await permissionService.isTenantAiEnabled(tenantId);
  const conversationId = await conversationRepo.create({
    tenantId,
    tenantCustomerId,
    channel,
    channelIdentifier,
    displayName,
    mode: aiOn ? CONVERSATION_MODE.AI_ACTIVE : CONVERSATION_MODE.HUMAN_ACTIVE,
    status: CONVERSATION_STATUS.OPEN,
  });
  return conversationRepo.findById(conversationId, tenantId);
}

async function appendAndMaybeReply({
  tenant,
  conversation,
  body,
  providerMessageId = null,
  sendWhatsApp = false,
}) {
  if (providerMessageId) {
    const dup = await conversationRepo.findMessageByProviderId(providerMessageId);
    if (dup) return { duplicate: true, conversationId: dup.conversation_id };
  }

  await conversationRepo.appendMessage({
    tenantId: tenant.tenant_id,
    conversationId: conversation.conversation_id,
    senderType: CONVERSATION_SENDER.CUSTOMER,
    body,
    providerMessageId,
  });

  if (wantsHumanHandoff(body)) {
    try {
      await handoffService.request({
        tenantId: tenant.tenant_id,
        conversationId: conversation.conversation_id,
        reason: 'customer_requested',
      });
    } catch (err) {
      logger.warn({ err }, 'Could not persist AI handoff row');
      await conversationRepo.update(conversation.conversation_id, tenant.tenant_id, {
        mode: CONVERSATION_MODE.HUMAN_ACTIVE,
        status: CONVERSATION_STATUS.HANDOFF_REQUESTED,
      });
    }
    const ack = cannedHandoffAck();
    await conversationRepo.appendMessage({
      tenantId: tenant.tenant_id,
      conversationId: conversation.conversation_id,
      senderType: CONVERSATION_SENDER.SYSTEM,
      body: ack,
      metadata: { kind: 'handoff_ack' },
    });
    if (sendWhatsApp) {
      await whatsappProvider.sendText({
        to: conversation.channel_identifier,
        body: ack,
        credentials: await whatsappProvider.getCredentials(tenant.tenant_id),
      });
    }
    return { conversationId: conversation.conversation_id, handoff: true };
  }

  const aiOn = aiConfig.enabled && await permissionService.isTenantAiEnabled(tenant.tenant_id);
  if (!aiOn && conversation.mode === CONVERSATION_MODE.AI_ACTIVE) {
    await conversationRepo.update(conversation.conversation_id, tenant.tenant_id, {
      mode: CONVERSATION_MODE.HUMAN_ACTIVE,
    });
    conversation.mode = CONVERSATION_MODE.HUMAN_ACTIVE;
  }

  if (!aiOn || !shouldAutoReply(conversation.mode)) {
    return { conversationId: conversation.conversation_id, queuedForStaff: true };
  }

  const history = await conversationRepo.listMessages(conversation.conversation_id, tenant.tenant_id, { limit: 40 });
  let reply = cannedWelcome(tenant.name);
  let metadata = { kind: 'scripted' };

  if (aiOn) {
    try {
      const turn = await orchestrator.runTurn({
        tenant,
        conversation,
        history,
        userMessage: body,
      });
      reply = turn.reply;
      metadata = { kind: 'agent', engine: turn.engine, intent: turn.intent, workflowState: turn.workflowState };
    } catch (err) {
      logger.warn({ err, conversationId: conversation.conversation_id }, 'AI turn failed');
      reply = 'I could not complete that safely. A team member can continue here. Bookings are only confirmed after payment is verified.';
      metadata = { kind: 'agent_fallback' };
    }
  } else {
    const alreadyWelcomed = history.some((row) => row.sender_type === CONVERSATION_SENDER.SYSTEM);
    if (alreadyWelcomed) {
      return { conversationId: conversation.conversation_id, queuedForStaff: true };
    }
  }

  await conversationRepo.appendMessage({
    tenantId: tenant.tenant_id,
    conversationId: conversation.conversation_id,
    senderType: CONVERSATION_SENDER.SYSTEM,
    body: reply,
    metadata,
  });
  if (sendWhatsApp) {
    await whatsappProvider.sendText({
      to: conversation.channel_identifier,
      body: reply,
      credentials: await whatsappProvider.getCredentials(tenant.tenant_id),
    });
  }
  return { conversationId: conversation.conversation_id, autoReplied: true, engine: metadata.engine || 'scripted' };
}

async function ingestWhatsAppPayload(payload, { signatureHeader, rawBody } = {}) {
  const messages = extractWhatsAppMessages(payload);
  const results = [];
  for (const msg of messages) {
    const tenantId = await whatsappProvider.findTenantIdByPhoneNumberId(msg.phoneNumberId);
    if (!tenantId) {
      logger.warn({ phoneNumberId: msg.phoneNumberId }, 'WhatsApp inbound for unknown phone number id');
      continue;
    }

    const credentials = await whatsappProvider.getCredentials(tenantId);
    const sig = whatsappProvider.verifyMetaSignature(rawBody, signatureHeader, credentials?.appSecret);
    if (!sig.ok) {
      logger.warn({ tenantId }, 'WhatsApp webhook signature mismatch');
      return { success: false, reason: 'SIGNATURE_INVALID' };
    }

    const tenant = await tenantRepo.findById(tenantId);
    if (!tenant || !['active', 'trial'].includes(tenant.status)) continue;

    const enabled = await tenantSettingRepo.getValue(tenantId, 'whatsapp_enabled');
    if (enabled === '0') continue;

    const e164 = normalizePhone(msg.from) || `+${whatsappDigits(msg.from) || msg.from}`;
    const matched = await matchCustomer({
      tenantId,
      phone: e164,
      name: msg.profileName,
    });
    if (matched?.blocked) continue;

    const conversation = await findOrCreateThread({
      tenantId,
      channel: CONVERSATION_CHANNEL.WHATSAPP,
      channelIdentifier: e164,
      tenantCustomerId: matched?.tenantCustomerId,
      displayName: msg.profileName || matched?.name,
    });

    const result = await appendAndMaybeReply({
      tenant,
      conversation,
      body: msg.text,
      providerMessageId: msg.providerMessageId,
      sendWhatsApp: true,
    });
    results.push(result);
  }
  return { success: true, data: { processed: results.length } };
}

async function listConversations(ctx) {
  const page = Number(ctx.ctxQuery.page || 1);
  const limit = Number(ctx.ctxQuery.limit || 30);
  const { rows, total } = await conversationRepo.listByTenant(ctx.ctxTenantId, {
    status: ctx.ctxQuery.status,
    channel: ctx.ctxQuery.channel,
    page,
    limit,
  });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function getConversation(ctx) {
  const conversation = await conversationRepo.findById(ctx.ctxParams.conversationId, ctx.ctxTenantId);
  if (!conversation) return { success: false, reason: 'CONVERSATION_NOT_FOUND' };
  const messages = await conversationRepo.listMessages(conversation.conversation_id, ctx.ctxTenantId, {
    afterId: ctx.ctxQuery.afterId,
    limit: Number(ctx.ctxQuery.limit || 200),
  });
  return { success: true, data: { conversation, messages } };
}

async function replyConversation(ctx) {
  const conversation = await conversationRepo.findById(ctx.ctxParams.conversationId, ctx.ctxTenantId);
  if (!conversation) return { success: false, reason: 'CONVERSATION_NOT_FOUND' };
  const body = String(ctx.ctxBody.body || '').trim();
  if (!body) return { success: false, reason: 'MESSAGE_REQUIRED' };

  const messageId = await conversationRepo.appendMessage({
    tenantId: ctx.ctxTenantId,
    conversationId: conversation.conversation_id,
    senderType: CONVERSATION_SENDER.STAFF,
    senderUserId: ctx.ctxUserId,
    body,
  });
  await conversationRepo.update(conversation.conversation_id, ctx.ctxTenantId, {
    mode: CONVERSATION_MODE.HUMAN_ACTIVE,
    status: CONVERSATION_STATUS.OPEN,
  });

  if (conversation.channel === CONVERSATION_CHANNEL.WHATSAPP) {
    const sent = await whatsappProvider.sendText({
      to: conversation.channel_identifier,
      body,
      credentials: await whatsappProvider.getCredentials(ctx.ctxTenantId),
    });
    if (!sent.success) return { success: false, reason: 'WHATSAPP_SEND_FAILED', error: sent.error };
  }

  return {
    success: true,
    data: { messageId, conversationId: conversation.conversation_id },
    audit: {
      action: AUDIT_ACTION.CONVERSATION_REPLIED,
      targetType: 'conversation',
      targetId: conversation.conversation_id,
    },
  };
}

async function setHandoff(ctx) {
  const conversation = await conversationRepo.findById(ctx.ctxParams.conversationId, ctx.ctxTenantId);
  if (!conversation) return { success: false, reason: 'CONVERSATION_NOT_FOUND' };
  const takeOver = ctx.ctxBody.takeOver !== false;
  const canResumeAi = !takeOver && aiConfig.enabled
    && await permissionService.isTenantAiEnabled(ctx.ctxTenantId);
  const nextMode = takeOver || !canResumeAi
    ? CONVERSATION_MODE.HUMAN_ACTIVE
    : CONVERSATION_MODE.AI_ACTIVE;
  await conversationRepo.update(conversation.conversation_id, ctx.ctxTenantId, {
    mode: nextMode,
    status: CONVERSATION_STATUS.OPEN,
    workflow_state: nextMode === CONVERSATION_MODE.HUMAN_ACTIVE
      ? AI_WORKFLOW_STATE.HANDOFF
      : AI_WORKFLOW_STATE.DISCOVERY,
  });
  return {
    success: true,
    data: {
      conversationId: conversation.conversation_id,
      mode: nextMode,
    },
    audit: {
      action: AUDIT_ACTION.CONVERSATION_HANDOFF,
      targetType: 'conversation',
      targetId: conversation.conversation_id,
    },
  };
}

async function getChannelConfig(ctx) {
  const [whatsappCreds, phoneNumberId, whatsappEnabled, websiteEnabled, websiteOrigin] = await Promise.all([
    tenantSettingRepo.getValue(ctx.ctxTenantId, 'whatsapp_credentials'),
    tenantSettingRepo.getValue(ctx.ctxTenantId, 'whatsapp_phone_number_id'),
    tenantSettingRepo.getValue(ctx.ctxTenantId, 'whatsapp_enabled'),
    tenantSettingRepo.getValue(ctx.ctxTenantId, 'website_chat_enabled'),
    tenantSettingRepo.getValue(ctx.ctxTenantId, 'website_origin'),
  ]);
  const tenant = await tenantRepo.findById(ctx.ctxTenantId);
  const portal = env.app.portalBaseUrl;
  return {
    success: true,
    data: {
      whatsapp: {
        configured: Boolean(whatsappCreds),
        enabled: whatsappEnabled !== '0' && Boolean(whatsappCreds),
        phoneNumberId: phoneNumberId || null,
      },
      websiteChat: {
        enabled: websiteEnabled === '1',
        slug: tenant?.slug || null,
        origin: websiteOrigin || null,
        publicPath: tenant?.slug ? `/chat/${tenant.slug}` : null,
        publicUrl: tenant?.slug && portal ? `${portal}/chat/${tenant.slug}` : null,
        apiBase: '/api/v1',
      },
    },
  };
}

async function saveWhatsappChannel(ctx) {
  const { phoneNumberId, accessToken, appSecret, wabaId, displayNumber, enabled } = ctx.ctxBody;
  const encrypted = encrypt(JSON.stringify({
    phoneNumberId,
    accessToken,
    appSecret: appSecret || null,
    wabaId: wabaId || null,
    displayNumber: displayNumber || null,
  }));
  await tenantSettingRepo.upsertValue(ctx.ctxTenantId, 'whatsapp_credentials', encrypted, ctx.ctxUserId);
  await tenantSettingRepo.upsertValue(ctx.ctxTenantId, 'whatsapp_phone_number_id', phoneNumberId, ctx.ctxUserId);
  await tenantSettingRepo.upsertValue(
    ctx.ctxTenantId,
    'whatsapp_enabled',
    enabled === false ? '0' : '1',
    ctx.ctxUserId,
  );
  return {
    success: true,
    data: { configured: true, channel: 'whatsapp' },
    audit: {
      action: AUDIT_ACTION.CHANNEL_WHATSAPP_SAVED,
      targetType: 'tenant',
      targetId: ctx.ctxTenantId,
    },
  };
}

async function saveWebsiteChannel(ctx) {
  await tenantSettingRepo.upsertValue(
    ctx.ctxTenantId,
    'website_chat_enabled',
    ctx.ctxBody.enabled ? '1' : '0',
    ctx.ctxUserId,
  );
  if (ctx.ctxBody.origin !== undefined) {
    const origin = parseOrigin(ctx.ctxBody.origin);
    await tenantSettingRepo.upsertValue(
      ctx.ctxTenantId,
      'website_origin',
      origin || '',
      ctx.ctxUserId,
    );
    invalidateWebsiteOriginCache();
  }
  return {
    success: true,
    data: {
      enabled: Boolean(ctx.ctxBody.enabled),
      origin: parseOrigin(ctx.ctxBody.origin) || null,
      channel: 'website',
    },
  };
}

async function publicChatInfo(ctx) {
  const tenant = await tenantRepo.findBySlug(ctx.ctxParams.slug);
  if (!tenant || !['active', 'trial'].includes(tenant.status)) {
    return { success: false, reason: 'PUBLIC_CHAT_NOT_FOUND' };
  }
  const enabled = await tenantSettingRepo.getValue(tenant.tenant_id, 'website_chat_enabled');
  if (enabled !== '1') return { success: false, reason: 'PUBLIC_CHAT_DISABLED' };
  const full = await tenantRepo.findById(tenant.tenant_id);
  return {
    success: true,
    data: {
      name: full.name,
      slug: full.slug,
      primaryColor: full.primary_color,
      secondaryColor: full.secondary_color,
      timezone: full.default_timezone,
    },
  };
}

function chatExpiresAt() {
  const expires = new Date();
  expires.setDate(expires.getDate() + 7);
  return expires.toISOString().slice(0, 19).replace('T', ' ');
}

async function publicStartChat(ctx) {
  const info = await publicChatInfo(ctx);
  if (!info.success) return info;
  const tenant = await tenantRepo.findBySlug(ctx.ctxParams.slug);
  const phone = ctx.ctxBody.phone ? normalizePhone(ctx.ctxBody.phone) : null;
  const name = String(ctx.ctxBody.name || '').trim() || null;
  let matched = null;
  if (phone) {
    matched = await matchCustomer({ tenantId: tenant.tenant_id, phone, name, email: ctx.ctxBody.email });
    if (matched?.blocked) return { success: false, reason: 'CUSTOMER_BLOCKED' };
  }

  const token = generateToken(32);
  const sessionIdPlaceholder = hashToken(token).slice(0, 32);
  const channelIdentifier = phone || `web:${sessionIdPlaceholder}`;
  const conversation = await findOrCreateThread({
    tenantId: tenant.tenant_id,
    channel: CONVERSATION_CHANNEL.WEBSITE,
    channelIdentifier,
    tenantCustomerId: matched?.tenantCustomerId || null,
    displayName: name || matched?.name || 'Website visitor',
  });

  await conversationRepo.createWebsiteSession({
    tenantId: tenant.tenant_id,
    conversationId: conversation.conversation_id,
    tokenHash: hashToken(token),
    expiresAt: chatExpiresAt(),
  });

  const existing = await conversationRepo.listMessages(conversation.conversation_id, tenant.tenant_id, { limit: 5 });
  if (!existing.length) {
    const full = await tenantRepo.findById(tenant.tenant_id);
    await conversationRepo.appendMessage({
      tenantId: tenant.tenant_id,
      conversationId: conversation.conversation_id,
      senderType: CONVERSATION_SENDER.SYSTEM,
      body: cannedWelcome(full.name),
      metadata: { kind: 'scripted' },
    });
  }

  const messages = await conversationRepo.listMessages(conversation.conversation_id, tenant.tenant_id, { limit: 50 });
  return {
    success: true,
    data: {
      sessionToken: token,
      conversationId: conversation.conversation_id,
      salon: info.data,
      messages,
    },
  };
}

async function resolvePublicSession(ctx) {
  const token = ctx.ctxChatToken;
  if (!token) return { success: false, reason: 'PUBLIC_CHAT_UNAUTHORIZED' };
  const session = await conversationRepo.findWebsiteSession(hashToken(token));
  if (!session) return { success: false, reason: 'PUBLIC_CHAT_UNAUTHORIZED' };
  const tenant = await tenantRepo.findBySlug(ctx.ctxParams.slug);
  if (!tenant || tenant.tenant_id !== session.tenant_id) {
    return { success: false, reason: 'PUBLIC_CHAT_UNAUTHORIZED' };
  }
  return { success: true, session, tenant };
}

async function publicListMessages(ctx) {
  const resolved = await resolvePublicSession(ctx);
  if (!resolved.success) return resolved;
  const messages = await conversationRepo.listMessages(
    resolved.session.conversation_id,
    resolved.session.tenant_id,
    { afterId: ctx.ctxQuery.afterId, limit: Number(ctx.ctxQuery.limit || 100) },
  );
  return { success: true, data: { conversationId: resolved.session.conversation_id, messages } };
}

async function publicPostMessage(ctx) {
  const resolved = await resolvePublicSession(ctx);
  if (!resolved.success) return resolved;
  const body = String(ctx.ctxBody.body || '').trim();
  if (!body) return { success: false, reason: 'MESSAGE_REQUIRED' };
  const conversation = await conversationRepo.findById(
    resolved.session.conversation_id,
    resolved.session.tenant_id,
  );
  const tenant = await tenantRepo.findById(resolved.session.tenant_id);
  await appendAndMaybeReply({ tenant, conversation, body, sendWhatsApp: false });
  const messages = await conversationRepo.listMessages(
    conversation.conversation_id,
    tenant.tenant_id,
    { afterId: ctx.ctxQuery.afterId, limit: 100 },
  );
  return { success: true, data: { conversationId: conversation.conversation_id, messages } };
}

module.exports = {
  matchCustomer,
  ingestWhatsAppPayload,
  listConversations,
  getConversation,
  replyConversation,
  setHandoff,
  getChannelConfig,
  saveWhatsappChannel,
  saveWebsiteChannel,
  publicChatInfo,
  publicStartChat,
  publicListMessages,
  publicPostMessage,
};
