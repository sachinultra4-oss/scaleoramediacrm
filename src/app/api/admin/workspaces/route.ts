import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSuperAdminEmail } from "@/lib/scaleora/super-admin";

function getAdminDb() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

async function verifySuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }
  if (!isSuperAdminEmail(user.email)) {
    return {
      ok: false as const,
      status: 403,
      error: "Scaleora Super Admin access required",
    };
  }
  return { ok: true as const, user };
}

export async function GET() {
  const auth = await verifySuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const adminDb = getAdminDb();
  const [accountsRes, profilesRes, contactsRes, activitiesRes] =
    await Promise.all([
      adminDb
        .from("accounts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      adminDb.from("profiles").select("id, account_id"),
      adminDb.from("contacts").select("id, account_id"),
      adminDb
        .from("business_activities")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

  if (accountsRes.error) {
    return NextResponse.json(
      { error: accountsRes.error.message },
      { status: 500 },
    );
  }

  const memberCounts: Record<string, number> = {};
  for (const p of profilesRes.data ?? []) {
    if (p.account_id) {
      memberCounts[p.account_id] = (memberCounts[p.account_id] ?? 0) + 1;
    }
  }

  const contactCounts: Record<string, number> = {};
  for (const c of contactsRes.data ?? []) {
    if (c.account_id) {
      contactCounts[c.account_id] = (contactCounts[c.account_id] ?? 0) + 1;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const workspaces = ((accountsRes.data ?? []) as any[]).map((acc) => ({
    id: acc.id,
    name: acc.name,
    industry: acc.industry ?? "general",
    default_currency: acc.default_currency ?? "USD",
    onboarding_completed: Boolean(acc.onboarding_completed),
    subscription_plan: acc.subscription_plan ?? "starter",
    subscription_status: acc.subscription_status ?? "active",
    member_count: memberCounts[acc.id] ?? 0,
    contact_count: contactCounts[acc.id] ?? 0,
    created_at: acc.created_at,
  }));

  return NextResponse.json({
    workspaces,
    totalUsers: (profilesRes.data ?? []).length,
    recentActivities: activitiesRes.data ?? [],
  });
}

export async function PATCH(request: Request) {
  const auth = await verifySuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    accountId?: string;
    subscription_plan?: string;
    subscription_status?: string;
  } | null;

  if (!body?.accountId) {
    return NextResponse.json(
      { error: "accountId is required" },
      { status: 400 },
    );
  }

  const patch: Record<string, unknown> = {};
  if (body.subscription_plan) patch.subscription_plan = body.subscription_plan;
  if (body.subscription_status)
    patch.subscription_status = body.subscription_status;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "No subscription fields provided" },
      { status: 400 },
    );
  }

  const adminDb = getAdminDb();
  const { error } = await adminDb
    .from("accounts")
    .update(patch)
    .eq("id", body.accountId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
