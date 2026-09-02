'use strict';

const {
  whatsappDigits,
  wantsHumanHandoff,
  cannedWelcome,
  cannedHandoffAck,
  shouldAutoReply,
  extractWhatsAppMessages,
} = require('../../src/utils/conversationMath');

describe('conversation math', () => {
  test('normalises WhatsApp digits from Kenyan mobiles', () => {
    expect(whatsappDigits('0712345678')).toBe('254712345678');
    expect(whatsappDigits('+254712345678')).toBe('254712345678');
  });

  test('detects a request for a human without treating every message as a handoff', () => {
    expect(wantsHumanHandoff('I want to talk to a person')).toBe(true);
    expect(wantsHumanHandoff('Can I speak to staff please')).toBe(true);
    expect(wantsHumanHandoff('Do you have braids tomorrow?')).toBe(false);
  });

  test('scripted welcome names the salon and refuses to confirm bookings', () => {
    const text = cannedWelcome('Glamour Spa');
    expect(text).toContain('Glamour Spa');
    expect(text.toLowerCase()).toContain('confirm');
  });

  test('handoff ack still refuses unverified bookings', () => {
    expect(cannedHandoffAck().toLowerCase()).toContain('confirm');
  });

  test('auto-reply only runs while the thread is in scripted mode', () => {
    expect(shouldAutoReply('AI_ACTIVE')).toBe(true);
    expect(shouldAutoReply('HUMAN_ACTIVE')).toBe(false);
  });

  test('extracts inbound WhatsApp text messages and skips status callbacks', () => {
    const messages = extractWhatsAppMessages({
      entry: [{
        changes: [{
          value: {
            metadata: { phone_number_id: '12345' },
            contacts: [{ wa_id: '254712345678', profile: { name: 'Amina' } }],
            statuses: [{ id: 'wamid.status', status: 'delivered' }],
            messages: [{
              from: '254712345678',
              id: 'wamid.abc',
              type: 'text',
              text: { body: 'Hello' },
            }],
          },
        }],
      }],
    });
    expect(messages).toEqual([{
      phoneNumberId: '12345',
      from: '254712345678',
      providerMessageId: 'wamid.abc',
      type: 'text',
      text: 'Hello',
      profileName: 'Amina',
    }]);
  });
});
