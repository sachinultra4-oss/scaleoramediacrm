import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  isYCloudConfig,
  normalizeE164,
  parseYCloudInboundWebhook,
  verifyYCloudSignature,
} from './ycloud';

describe('YCloud WhatsApp helpers', () => {
  it('normalizes phone numbers to E.164 format', () => {
    expect(normalizeE164('919876543210')).toBe('+919876543210');
    expect(normalizeE164('+1 (555) 123-4567')).toBe('+15551234567');
  });

  it('detects YCloud config rows cleanly', () => {
    expect(isYCloudConfig({ waba_id: 'ycloud' })).toBe(true);
    expect(isYCloudConfig({ waba_id: 'YCLOUD' })).toBe(true);
    expect(isYCloudConfig({ waba_id: '1234567890' })).toBe(false);
  });

  it('parses inbound text webhook payloads from YCloud', () => {
    const parsed = parseYCloudInboundWebhook({
      id: 'evt_1',
      type: 'whatsapp.inbound_message.received',
      whatsappInboundMessage: {
        id: 'yc_1',
        wamid: 'wamid.ABC',
        from: '+919876543210',
        to: '+15551112222',
        sendTime: '2026-12-21T08:00:00.000Z',
        type: 'text',
        text: { body: 'Hi, I need a quote!' },
        customerProfile: { name: 'Aarav Sharma' },
      },
    });
    expect(parsed).toEqual({
      eventId: 'evt_1',
      messageId: 'wamid.ABC',
      wamid: 'wamid.ABC',
      from: '+919876543210',
      to: '+15551112222',
      contactName: 'Aarav Sharma',
      type: 'text',
      text: 'Hi, I need a quote!',
      sendTime: '2026-12-21T08:00:00.000Z',
    });
  });

  it('verifies YCloud HMAC-SHA256 webhook signatures', () => {
    const secret = 'whsec_test_123';
    const rawBody = JSON.stringify({ hello: 'world' });
    const ts = '1700000000';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${ts}.${rawBody}`, 'utf8')
      .digest('hex');

    expect(
      verifyYCloudSignature({
        rawBody,
        header: `t=${ts},s=${sig}`,
        secret,
      }),
    ).toBe(true);
    expect(
      verifyYCloudSignature({
        rawBody,
        header: `t=${ts},s=deadbeef`,
        secret,
      }),
    ).toBe(false);
  });
});
