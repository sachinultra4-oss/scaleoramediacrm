import crypto from 'node:crypto';

export const YCLOUD_API_BASE = 'https://api.ycloud.com/v2';

export interface YCloudInboundMessage {
  eventId: string;
  messageId: string;
  wamid: string | null;
  from: string;
  to: string;
  contactName: string | null;
  type: string;
  text: string;
  sendTime: string;
}

export function normalizeE164(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '').trim();
  if (!digits) return '';
  return digits.startsWith('+') ? digits : `+${digits}`;
}

export function isYCloudConfig(config: { waba_id?: string | null }): boolean {
  return (config.waba_id ?? '').trim().toLowerCase() === 'ycloud';
}

/**
 * Parses a YCloud `whatsapp.inbound_message.received` webhook envelope.
 * Returns null for non-inbound events or payloads missing sender/recipient.
 */
export function parseYCloudInboundWebhook(
  payload: unknown,
): YCloudInboundMessage | null {
  if (!payload || typeof payload !== 'object') return null;
  const env = payload as Record<string, unknown>;
  if (env.type !== 'whatsapp.inbound_message.received') return null;

  const msg = env.whatsappInboundMessage as Record<string, unknown> | undefined;
  if (!msg || typeof msg !== 'object') return null;

  const from = typeof msg.from === 'string' ? normalizeE164(msg.from) : '';
  const to = typeof msg.to === 'string' ? normalizeE164(msg.to) : '';
  const messageId =
    typeof msg.wamid === 'string' && msg.wamid
      ? msg.wamid
      : typeof msg.id === 'string'
        ? msg.id
        : '';

  if (!from || !to || !messageId) return null;

  const type = typeof msg.type === 'string' ? msg.type : 'text';
  const textObj = msg.text as Record<string, unknown> | undefined;
  const captionObj = msg[type] as Record<string, unknown> | undefined;
  const text =
    type === 'text' && typeof textObj?.body === 'string'
      ? textObj.body
      : typeof captionObj?.caption === 'string'
        ? captionObj.caption
        : `[${type}]`;

  const profile = msg.customerProfile as Record<string, unknown> | undefined;
  const contactName =
    typeof profile?.name === 'string' && profile.name.trim()
      ? profile.name.trim()
      : null;

  return {
    eventId: typeof env.id === 'string' ? env.id : messageId,
    messageId,
    wamid: typeof msg.wamid === 'string' ? msg.wamid : null,
    from,
    to,
    contactName,
    type,
    text,
    sendTime:
      typeof msg.sendTime === 'string'
        ? msg.sendTime
        : new Date().toISOString(),
  };
}

/**
 * Verifies the `YCloud-Signature: t=<timestamp>,s=<hex_hmac>` header.
 * Returns true if the computed HMAC-SHA256 matches `s` in constant time.
 */
export function verifyYCloudSignature(params: {
  rawBody: string;
  header: string | null;
  secret: string;
}): boolean {
  if (!params.header || !params.secret) return false;
  const parts = Object.fromEntries(
    params.header.split(',').map((pair) => {
      const idx = pair.indexOf('=');
      return idx === -1
        ? [pair.trim(), '']
        : [pair.slice(0, idx).trim(), pair.slice(idx + 1).trim()];
    }),
  );
  const timestamp = parts.t;
  const signature = parts.s;
  if (!timestamp || !signature) return false;

  const signedPayload = `${timestamp}.${params.rawBody}`;
  const expected = crypto
    .createHmac('sha256', params.secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function sendYCloudTextMessage(params: {
  apiKey: string;
  from: string;
  to: string;
  body: string;
  replyToMessageId?: string;
}): Promise<{ id: string; wamid?: string; status: string }> {
  const payload: Record<string, unknown> = {
    from: normalizeE164(params.from),
    to: normalizeE164(params.to),
    type: 'text',
    text: { body: params.body, preview_url: true },
  };
  if (params.replyToMessageId) {
    payload.context = { message_id: params.replyToMessageId };
  }

  const res = await fetch(`${YCLOUD_API_BASE}/whatsapp/messages/sendDirectly`, {
    method: 'POST',
    headers: {
      'X-API-Key': params.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      (data.error as { message?: string } | undefined)?.message ||
      (typeof data.message === 'string' ? data.message : null) ||
      `YCloud API error (${res.status})`;
    throw new Error(errMsg);
  }

  return {
    id: String(data.id ?? ''),
    wamid: typeof data.wamid === 'string' ? data.wamid : undefined,
    status: String(data.status ?? 'accepted'),
  };
}

export async function fetchYCloudPhoneNumbers(
  apiKey: string,
): Promise<{ phoneNumber: string; verifiedName?: string }[]> {
  const res = await fetch(`${YCLOUD_API_BASE}/whatsapp/phoneNumbers`, {
    headers: { 'X-API-Key': apiKey },
  });
  if (!res.ok) {
    throw new Error(`Invalid YCloud API key (HTTP ${res.status})`);
  }
  const data = (await res.json().catch(() => ({}))) as {
    items?: { phoneNumber?: string; verifiedName?: string }[];
  };
  return (data.items ?? [])
    .filter((i): i is { phoneNumber: string; verifiedName?: string } =>
      Boolean(i.phoneNumber),
    )
    .map((i) => ({
      phoneNumber: normalizeE164(i.phoneNumber),
      verifiedName: i.verifiedName,
    }));
}
