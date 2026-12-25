import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/supabase/admin-client';
import { encrypt } from '@/lib/whatsapp/encryption';
import {
  fetchYCloudPhoneNumbers,
  isYCloudConfig,
  normalizeE164,
} from '@/lib/whatsapp/ycloud';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const { data, error } = await supabaseAdmin()
      .from('whatsapp_config')
      .select('id, phone_number_id, waba_id, status, updated_at')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (error) {
      console.error('[whatsapp/ycloud/config] GET failed:', error);
      return NextResponse.json(
        { connected: false, error: 'Failed to load WhatsApp configuration' },
        { status: 500 },
      );
    }

    if (!data || !isYCloudConfig(data)) {
      return NextResponse.json({ connected: false });
    }

    return NextResponse.json({
      connected: data.status === 'connected',
      phoneNumber: data.phone_number_id,
      status: data.status,
      updatedAt: data.updated_at,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = (await request.json().catch(() => null)) as {
      apiKey?: string;
      phoneNumber?: string;
      webhookSecret?: string;
      skipVerify?: boolean;
    } | null;

    const apiKey = body?.apiKey?.trim() ?? '';
    let phoneNumber = body?.phoneNumber ? normalizeE164(body.phoneNumber) : '';
    const webhookSecret = body?.webhookSecret?.trim() || 'ycloud';

    if (!apiKey) {
      return NextResponse.json(
        { error: 'YCloud API Key is required' },
        { status: 400 },
      );
    }

    // Verify API key against YCloud and auto-pick the first phone number if blank
    if (!body?.skipVerify) {
      try {
        const numbers = await fetchYCloudPhoneNumbers(apiKey);
        if (!phoneNumber && numbers.length > 0) {
          phoneNumber = numbers[0].phoneNumber;
        }
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : 'Could not verify YCloud API key',
          },
          { status: 400 },
        );
      }
    }

    if (!phoneNumber) {
      return NextResponse.json(
        { error: 'WhatsApp Business Phone Number (with country code) is required' },
        { status: 400 },
      );
    }

    const db = supabaseAdmin();

    // Check if another workspace already claims this phone number
    const { data: claimed, error: claimedError } = await db
      .from('whatsapp_config')
      .select('account_id')
      .eq('phone_number_id', phoneNumber)
      .neq('account_id', ctx.accountId)
      .maybeSingle();

    if (claimedError) {
      console.error('[whatsapp/ycloud/config] phone check failed:', claimedError);
      return NextResponse.json(
        { error: 'Failed to validate phone number availability' },
        { status: 500 },
      );
    }

    if (claimed) {
      return NextResponse.json(
        { error: 'This WhatsApp phone number is already connected to another workspace.' },
        { status: 409 },
      );
    }

    const encrypted = encrypt(apiKey);
    const now = new Date().toISOString();

    const { data: existing, error: existingError } = await db
      .from('whatsapp_config')
      .select('id')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (existingError) {
      console.error('[whatsapp/ycloud/config] existing lookup failed:', existingError);
      return NextResponse.json(
        { error: 'Failed to check existing WhatsApp configuration' },
        { status: 500 },
      );
    }

    const rowData = {
      waba_id: 'ycloud',
      phone_number_id: phoneNumber,
      access_token: encrypted,
      verify_token: webhookSecret,
      status: 'connected',
      connected_at: now,
      updated_at: now,
    };

    const { error } = existing
      ? await db
          .from('whatsapp_config')
          .update(rowData)
          .eq('account_id', ctx.accountId)
      : await db.from('whatsapp_config').insert({
          account_id: ctx.accountId,
          user_id: ctx.userId,
          ...rowData,
        });

    if (error) {
      console.error('[whatsapp/ycloud/config] save failed:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      connected: true,
      phoneNumber,
      provider: 'ycloud',
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireRole('admin');
    const { error } = await supabaseAdmin()
      .from('whatsapp_config')
      .delete()
      .eq('account_id', ctx.accountId)
      .eq('waba_id', 'ycloud');

    if (error) {
      console.error('[whatsapp/ycloud/config] DELETE failed:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ disconnected: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
