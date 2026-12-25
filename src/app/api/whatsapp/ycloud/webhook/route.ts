import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin-client';
import {
  normalizeE164,
  parseYCloudInboundWebhook,
  verifyYCloudSignature,
} from '@/lib/whatsapp/ycloud';

export async function POST(request: Request) {
  const rawBody = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const envelope = payload as { type?: string };
  if (envelope?.type === 'whatsapp.message.updated') {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const inbound = parseYCloudInboundWebhook(payload);
  if (!inbound) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const db = supabaseAdmin();
  const normalizedTo = normalizeE164(inbound.to);
  const digitsTo = normalizedTo.replace(/\D/g, '');

  // Match the YCloud config row for this business phone number
  const { data: configs } = await db
    .from('whatsapp_config')
    .select('id, account_id, user_id, phone_number_id, verify_token')
    .eq('waba_id', 'ycloud');

  const config = (configs ?? []).find((c) => {
    const cDigits = String(c.phone_number_id ?? '').replace(/\D/g, '');
    return cDigits && cDigits === digitsTo;
  });

  if (!config) {
    return NextResponse.json({ ok: true, unmatched: true });
  }

  // Optional signature verification if a webhook secret (other than default) is set
  const secret =
    typeof config.verify_token === 'string' && config.verify_token !== 'ycloud'
      ? config.verify_token
      : '';
  if (secret) {
    const sigOk = verifyYCloudSignature({
      rawBody,
      header: request.headers.get('ycloud-signature'),
      secret,
    });
    if (!sigOk) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
  }

  const digitsFrom = inbound.from.replace(/\D/g, '');

  // Find or create contact
  let { data: contact } = await db
    .from('contacts')
    .select('id, name')
    .eq('account_id', config.account_id)
    .eq('phone_normalized', digitsFrom)
    .maybeSingle();

  if (!contact) {
    const { data: created } = await db
      .from('contacts')
      .insert({
        account_id: config.account_id,
        user_id: config.user_id,
        phone: inbound.from,
        name: inbound.contactName,
        lead_source: 'WhatsApp (YCloud)',
        lead_status: 'New',
      })
      .select('id, name')
      .single();
    contact = created;
  }

  if (!contact) {
    return NextResponse.json({ error: 'Could not resolve contact' }, { status: 500 });
  }

  // Find or create conversation
  let { data: conv } = await db
    .from('conversations')
    .select('id, unread_count')
    .eq('account_id', config.account_id)
    .eq('contact_id', contact.id)
    .maybeSingle();

  if (!conv) {
    const { data: createdConv } = await db
      .from('conversations')
      .insert({
        account_id: config.account_id,
        user_id: config.user_id,
        contact_id: contact.id,
        status: 'open',
        unread_count: 0,
      })
      .select('id, unread_count')
      .single();
    conv = createdConv;
  }

  if (!conv) {
    return NextResponse.json({ error: 'Could not resolve conversation' }, { status: 500 });
  }

  // Idempotent message insert
  const { data: inserted } = await db
    .from('messages')
    .upsert(
      {
        conversation_id: conv.id,
        message_id: inbound.messageId,
        sender_type: 'customer',
        content_type: inbound.type === 'text' ? 'text' : inbound.type,
        content_text: inbound.text,
        status: 'delivered',
        created_at: inbound.sendTime,
      },
      { onConflict: 'conversation_id,message_id', ignoreDuplicates: true },
    )
    .select('id');

  if (inserted && inserted.length > 0) {
    await db
      .from('conversations')
      .update({
        status: 'open',
        last_message_text: inbound.text,
        last_message_at: inbound.sendTime,
        last_inbound_at: inbound.sendTime,
        unread_count: (conv.unread_count ?? 0) + 1,
      })
      .eq('id', conv.id);
  }

  return NextResponse.json({ ok: true });
}
