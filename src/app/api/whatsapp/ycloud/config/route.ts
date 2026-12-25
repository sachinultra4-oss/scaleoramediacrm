import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';
import {
  fetchYCloudPhoneNumbers,
  isYCloudConfig,
  normalizeE164,
} from '@/lib/whatsapp/ycloud';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const { data } = await ctx.supabase
      .from('whatsapp_config')
      .select('id, phone_number_id, waba_id, status, updated_at')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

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

    const encrypted = encrypt(apiKey);

    const { error } = await ctx.supabase.from('whatsapp_config').upsert(
      {
        account_id: ctx.accountId,
        user_id: ctx.userId,
        waba_id: 'ycloud',
        phone_number_id: phoneNumber,
        access_token: encrypted,
        verify_token: webhookSecret,
        status: 'connected',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'account_id' },
    );

    if (error) {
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
    const { error } = await ctx.supabase
      .from('whatsapp_config')
      .delete()
      .eq('account_id', ctx.accountId)
      .eq('waba_id', 'ycloud');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ disconnected: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
