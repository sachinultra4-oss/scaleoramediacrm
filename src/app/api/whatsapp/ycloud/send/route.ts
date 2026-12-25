import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/supabase/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';
import { isYCloudConfig, sendYCloudTextMessage } from '@/lib/whatsapp/ycloud';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = (await request.json().catch(() => null)) as {
      to?: string;
      text?: string;
      conversationId?: string;
    } | null;

    const to = body?.to?.trim() ?? '';
    const text = body?.text?.trim() ?? '';
    if (!to || !text) {
      return NextResponse.json(
        { error: 'Recipient phone and message text are required' },
        { status: 400 },
      );
    }

    const { data: config } = await supabaseAdmin()
      .from('whatsapp_config')
      .select('phone_number_id, waba_id, access_token')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (!config || !isYCloudConfig(config)) {
      return NextResponse.json(
        { error: 'YCloud is not connected for this workspace' },
        { status: 400 },
      );
    }

    const apiKey = decrypt(config.access_token);
    const result = await sendYCloudTextMessage({
      apiKey,
      from: config.phone_number_id,
      to,
      body: text,
    });

    if (body?.conversationId) {
      const { data: conv } = await ctx.supabase
        .from('conversations')
        .select('id')
        .eq('id', body.conversationId)
        .eq('account_id', ctx.accountId)
        .maybeSingle();

      if (conv) {
        const now = new Date().toISOString();
        await ctx.supabase.from('messages').insert({
          conversation_id: conv.id,
          message_id: result.wamid || result.id,
          sender_type: 'agent',
          content_type: 'text',
          content_text: text,
          status: 'sent',
          created_at: now,
        });
        await ctx.supabase
          .from('conversations')
          .update({
            last_message_text: text,
            last_message_at: now,
            last_reply_at: now,
          })
          .eq('id', conv.id)
          .eq('account_id', ctx.accountId);
      }
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
