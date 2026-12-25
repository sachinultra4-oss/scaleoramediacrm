import { beforeEach, describe, expect, it, vi } from 'vitest';

const accountState = vi.hoisted(() => ({
  role: 'admin' as 'owner' | 'admin' | 'agent' | 'viewer',
  accountId: 'acct-1',
  userId: 'user-1',
}));

const dbState = vi.hoisted(() => ({
  userClientReads: 0,
  userClientWrites: 0,
  adminInserts: [] as Record<string, unknown>[],
  adminUpdates: [] as { patch: Record<string, unknown>; scopes: [string, unknown][] }[],
  adminDeletes: [] as [string, unknown][][],
  adminSelectScopes: [] as [string, unknown][][],
  existingRow: null as { id: string } | null,
  claimedRow: null as { account_id: string } | null,
  getRow: null as Record<string, unknown> | null,
  writeError: null as { message: string } | null,
}));

function makeUserSupabase() {
  return {
    from: vi.fn((table: string) => {
      if (table === 'whatsapp_config') dbState.userClientReads += 1;
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'neq']) b[m] = vi.fn(() => b);
      for (const m of ['insert', 'update', 'upsert', 'delete']) {
        b[m] = vi.fn(() => {
          if (table === 'whatsapp_config') dbState.userClientWrites += 1;
          return b;
        });
      }
      b.maybeSingle = vi.fn(async () => ({ data: null, error: null }));
      b.then = (resolve: (v: unknown) => unknown) =>
        resolve({ data: null, error: { message: 'permission denied for table whatsapp_config' } });
      return b;
    }),
  };
}

function makeAdminSupabase() {
  return {
    from: vi.fn((table: string) => {
      const scopes: [string, unknown][] = [];
      let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let isNeqCheck = false;
      let patch: Record<string, unknown> = {};

      const b: Record<string, unknown> = {};
      b.select = vi.fn(() => {
        op = 'select';
        return b;
      });
      b.eq = vi.fn((col: string, val: unknown) => {
        scopes.push([col, val]);
        return b;
      });
      b.neq = vi.fn((col: string, val: unknown) => {
        isNeqCheck = true;
        scopes.push([col, val]);
        return b;
      });
      b.insert = vi.fn((row: Record<string, unknown>) => {
        op = 'insert';
        if (table === 'whatsapp_config') dbState.adminInserts.push(row);
        return b;
      });
      b.update = vi.fn((p: Record<string, unknown>) => {
        op = 'update';
        patch = p;
        return b;
      });
      b.delete = vi.fn(() => {
        op = 'delete';
        return b;
      });
      b.maybeSingle = vi.fn(async () => {
        if (table !== 'whatsapp_config') return { data: null, error: null };
        dbState.adminSelectScopes.push([...scopes]);
        if (isNeqCheck) return { data: dbState.claimedRow, error: null };
        // GET returns full status row; POST lookup checks existingRow
        return { data: dbState.getRow ?? dbState.existingRow, error: null };
      });
      b.then = (resolve: (v: unknown) => unknown) => {
        if (table === 'whatsapp_config') {
          if (op === 'update') dbState.adminUpdates.push({ patch, scopes: [...scopes] });
          if (op === 'delete') dbState.adminDeletes.push([...scopes]);
        }
        return resolve({ data: null, error: dbState.writeError });
      };
      return b;
    }),
  };
}

class MockForbiddenError extends Error {
  status = 403;
}

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: vi.fn(async () => ({
    supabase: makeUserSupabase(),
    accountId: accountState.accountId,
    userId: accountState.userId,
    role: accountState.role,
  })),
  requireRole: vi.fn(async (needed: string) => {
    const rank = { viewer: 0, agent: 1, admin: 2, owner: 3 };
    if (rank[accountState.role] < rank[needed as keyof typeof rank]) {
      throw new MockForbiddenError('Forbidden');
    }
    return {
      supabase: makeUserSupabase(),
      accountId: accountState.accountId,
      userId: accountState.userId,
      role: accountState.role,
    };
  }),
  toErrorResponse: vi.fn((err: unknown) => {
    const status = err instanceof MockForbiddenError ? 403 : 500;
    return Response.json(
      { error: err instanceof Error ? err.message : 'Internal error' },
      { status },
    );
  }),
}));

vi.mock('@/lib/supabase/admin-client', () => ({
  supabaseAdmin: vi.fn(() => makeAdminSupabase()),
}));

vi.mock('@/lib/whatsapp/encryption', () => ({
  encrypt: vi.fn((value: string) => `enc:${value}`),
}));

vi.mock('@/lib/whatsapp/ycloud', () => ({
  fetchYCloudPhoneNumbers: vi.fn(async () => [{ phoneNumber: '+919876543210' }]),
  isYCloudConfig: vi.fn((row: { waba_id?: string | null }) => row.waba_id === 'ycloud'),
  normalizeE164: vi.fn((num: string) => (num.startsWith('+') ? num : `+${num}`)),
}));

import { DELETE, GET, POST } from './route';

describe('/api/whatsapp/ycloud/config', () => {
  beforeEach(() => {
    accountState.role = 'admin';
    accountState.accountId = 'acct-1';
    accountState.userId = 'user-1';
    dbState.userClientReads = 0;
    dbState.userClientWrites = 0;
    dbState.adminInserts = [];
    dbState.adminUpdates = [];
    dbState.adminDeletes = [];
    dbState.adminSelectScopes = [];
    dbState.existingRow = null;
    dbState.claimedRow = null;
    dbState.getRow = null;
    dbState.writeError = null;
  });

  it('GET returns only non-sensitive status fields via supabaseAdmin', async () => {
    dbState.getRow = {
      id: 'cfg-1',
      phone_number_id: '+919876543210',
      waba_id: 'ycloud',
      status: 'connected',
      updated_at: '2026-12-25T00:00:00Z',
    };

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      connected: true,
      phoneNumber: '+919876543210',
      status: 'connected',
      updatedAt: '2026-12-25T00:00:00Z',
    });
    expect(dbState.userClientReads).toBe(0);
    expect(dbState.adminSelectScopes[0]).toContainEqual(['account_id', 'acct-1']);
  });

  it('POST inserts encrypted credentials via supabaseAdmin and never writes via user client', async () => {
    const req = new Request('http://localhost/api/whatsapp/ycloud/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: 'yc-secret-key',
        phoneNumber: '+919876543210',
        skipVerify: true,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      connected: true,
      phoneNumber: '+919876543210',
      provider: 'ycloud',
    });
    expect(dbState.userClientWrites).toBe(0);
    expect(dbState.adminInserts).toHaveLength(1);
    expect(dbState.adminInserts[0]).toMatchObject({
      account_id: 'acct-1',
      user_id: 'user-1',
      waba_id: 'ycloud',
      phone_number_id: '+919876543210',
      access_token: 'enc:yc-secret-key',
      status: 'connected',
    });
  });

  it('POST updates existing row scoped to account_id via supabaseAdmin', async () => {
    dbState.existingRow = { id: 'cfg-1' };

    const req = new Request('http://localhost/api/whatsapp/ycloud/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: 'yc-new-key',
        phoneNumber: '+919876543210',
        skipVerify: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(dbState.userClientWrites).toBe(0);
    expect(dbState.adminInserts).toHaveLength(0);
    expect(dbState.adminUpdates).toHaveLength(1);
    expect(dbState.adminUpdates[0].scopes).toEqual([['account_id', 'acct-1']]);
    expect(dbState.adminUpdates[0].patch).toMatchObject({
      access_token: 'enc:yc-new-key',
      phone_number_id: '+919876543210',
      waba_id: 'ycloud',
      status: 'connected',
    });
  });

  it('POST returns 409 if phone number is already claimed by another workspace', async () => {
    dbState.claimedRow = { account_id: 'acct-other' };

    const req = new Request('http://localhost/api/whatsapp/ycloud/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: 'yc-secret-key',
        phoneNumber: '+919876543210',
        skipVerify: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(dbState.adminInserts).toHaveLength(0);
    expect(dbState.adminUpdates).toHaveLength(0);
  });

  it('POST rejects non-admin callers with 403', async () => {
    accountState.role = 'agent';

    const req = new Request('http://localhost/api/whatsapp/ycloud/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: 'yc-secret-key',
        phoneNumber: '+919876543210',
        skipVerify: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(dbState.adminInserts).toHaveLength(0);
  });

  it('DELETE disconnects YCloud scoped to account_id via supabaseAdmin', async () => {
    const res = await DELETE();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ disconnected: true });
    expect(dbState.userClientWrites).toBe(0);
    expect(dbState.adminDeletes).toEqual([
      [
        ['account_id', 'acct-1'],
        ['waba_id', 'ycloud'],
      ],
    ]);
  });

  it('DELETE rejects non-admin callers with 403', async () => {
    accountState.role = 'viewer';
    const res = await DELETE();
    expect(res.status).toBe(403);
    expect(dbState.adminDeletes).toHaveLength(0);
  });
});
