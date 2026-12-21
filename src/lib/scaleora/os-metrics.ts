import type { SupabaseClient } from "@supabase/supabase-js";
import type { Appointment, BusinessActivity, Contact } from "@/types";

export interface OsCommandMetrics {
  enquiriesToday: number;
  enquiriesThisMonth: number;
  newCustomers: number;
  activeCustomers: number;
  totalRevenue: number;
  pendingPayments: number;
  conversionRate: number | null;
  upcomingAppointments: number;
  followUpsDueCount: number;
  healthScore: {
    overall: number;
    conversionScore: number;
    collectionScore: number;
    followUpScore: number;
    responseScore: number;
  };
  monthlySeries: {
    label: string;
    enquiries: number;
    converted: number;
    revenue: number;
  }[];
  latestEnquiries: Contact[];
  followUpsDue: Contact[];
  upcomingAppointmentsList: (Appointment & { contact_name?: string | null })[];
  recentActivities: BusinessActivity[];
}

export interface ComputeMetricsInput {
  contacts: Contact[];
  wonDealsValue: number;
  wonDealsCount: number;
  appointments: (Appointment & { contact_name?: string | null })[];
  activities: BusinessActivity[];
  medianReplyMinutes: number | null;
  now?: Date;
}

const CONVERTED_STATUSES = new Set([
  "converted",
  "booked",
  "retainer signed",
  "order confirmed",
  "delivered",
  "completed",
  "advance paid",
  "under treatment",
]);

const LOST_STATUSES = new Set(["lost"]);

export function isConvertedStatus(status?: string | null): boolean {
  if (!status) return false;
  return CONVERTED_STATUSES.has(status.trim().toLowerCase());
}

export function isLostStatus(status?: string | null): boolean {
  if (!status) return false;
  return LOST_STATUSES.has(status.trim().toLowerCase());
}

/**
 * Pure computation of Scaleora OS command-centre KPIs and health scorecard
 * strictly from actual persisted business records.
 */
export function computeCommandMetrics(
  input: ComputeMetricsInput,
): OsCommandMetrics {
  const now = input.now ?? new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const endOfNext7Days = now.getTime() + 7 * 86_400_000;

  let enquiriesToday = 0;
  let enquiriesThisMonth = 0;
  let newCustomers = 0;
  let activeCustomers = 0;
  let paidFromContacts = 0;
  let pendingPayments = 0;
  let convertedContacts = 0;

  const followUpsDue: Contact[] = [];

  for (const c of input.contacts) {
    const enquiryTs = new Date(c.enquiry_date || c.created_at).getTime();
    if (!Number.isNaN(enquiryTs)) {
      if (enquiryTs >= startOfToday) enquiriesToday++;
      if (enquiryTs >= startOfMonth) enquiriesThisMonth++;
    }

    const status = c.lead_status ?? "New";
    const converted = isConvertedStatus(status);
    const lost = isLostStatus(status);

    if (converted) {
      convertedContacts++;
      if (!Number.isNaN(enquiryTs) && enquiryTs >= startOfMonth) {
        newCustomers++;
      }
    }

    if (!lost) {
      activeCustomers++;
    }

    const estimated = Number(c.estimated_value ?? 0) || 0;
    const paid = Number(c.amount_paid ?? 0) || 0;
    paidFromContacts += paid;
    if (!lost && estimated > paid) {
      pendingPayments += estimated - paid;
    }

    if (c.follow_up_at && !lost) {
      const fTs = new Date(c.follow_up_at).getTime();
      if (!Number.isNaN(fTs) && fTs <= endOfNext7Days) {
        followUpsDue.push(c);
      }
    }
  }

  followUpsDue.sort(
    (a, b) =>
      new Date(a.follow_up_at!).getTime() - new Date(b.follow_up_at!).getTime(),
  );

  // Total revenue uses actual recorded payments on customers + won deals value
  // (whichever is greater or additive if deals are separate — avoid double-counting
  // by taking max when contacts have no separate invoices yet, or summing won deals
  // when contact paid amounts are zero).
  const totalRevenue =
    paidFromContacts > 0 ? paidFromContacts : Number(input.wonDealsValue || 0);

  const totalLeads = input.contacts.length;
  const totalConverted = Math.max(convertedContacts, input.wonDealsCount);
  const conversionRate =
    totalLeads > 0 ? Math.min(1, totalConverted / totalLeads) : null;

  const upcomingAppointmentsList = input.appointments
    .filter(
      (a) =>
        a.status === "scheduled" &&
        new Date(a.scheduled_at).getTime() >= startOfToday,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_at).getTime() -
        new Date(b.scheduled_at).getTime(),
    );

  // 6-month real growth series from actual contact + payment dates
  const monthlyBuckets: {
    key: string;
    label: string;
    enquiries: number;
    converted: number;
    revenue: number;
  }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthlyBuckets.push({ key, label, enquiries: 0, converted: 0, revenue: 0 });
  }
  const bucketMap = new Map(monthlyBuckets.map((b) => [b.key, b]));
  for (const c of input.contacts) {
    const d = new Date(c.enquiry_date || c.created_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.enquiries += 1;
      if (isConvertedStatus(c.lead_status)) bucket.converted += 1;
      bucket.revenue += Number(c.amount_paid ?? 0) || 0;
    }
  }

  // Business health scorecard (0-100) derived strictly from actual operational data
  const conversionScore =
    conversionRate == null ? 0 : Math.min(100, Math.round(conversionRate * 250));
  const totalBilled = totalRevenue + pendingPayments;
  const collectionScore =
    totalBilled > 0 ? Math.round((totalRevenue / totalBilled) * 100) : 100;
  const overdueFollowUps = followUpsDue.filter(
    (c) => new Date(c.follow_up_at!).getTime() < now.getTime(),
  ).length;
  const followUpScore =
    followUpsDue.length === 0
      ? 100
      : Math.max(
          0,
          Math.round(
            ((followUpsDue.length - overdueFollowUps) / followUpsDue.length) *
              100,
          ),
        );
  const responseScore =
    input.medianReplyMinutes == null
      ? 100
      : input.medianReplyMinutes <= 5
        ? 100
        : input.medianReplyMinutes <= 15
          ? 85
          : input.medianReplyMinutes <= 60
            ? 65
            : 40;

  const overall =
    totalLeads === 0 && input.medianReplyMinutes == null
      ? 0
      : Math.round(
          (conversionScore + collectionScore + followUpScore + responseScore) /
            4,
        );

  const latestEnquiries = [...input.contacts]
    .sort(
      (a, b) =>
        new Date(b.enquiry_date || b.created_at).getTime() -
        new Date(a.enquiry_date || a.created_at).getTime(),
    )
    .slice(0, 6);

  return {
    enquiriesToday,
    enquiriesThisMonth,
    newCustomers,
    activeCustomers,
    totalRevenue,
    pendingPayments,
    conversionRate,
    upcomingAppointments: upcomingAppointmentsList.length,
    followUpsDueCount: followUpsDue.length,
    healthScore: {
      overall,
      conversionScore,
      collectionScore,
      followUpScore,
      responseScore,
    },
    monthlySeries: monthlyBuckets.map(({ label, enquiries, converted, revenue }) => ({
      label,
      enquiries,
      converted,
      revenue,
    })),
    latestEnquiries,
    followUpsDue: followUpsDue.slice(0, 6),
    upcomingAppointmentsList: upcomingAppointmentsList.slice(0, 6),
    recentActivities: input.activities.slice(0, 12),
  };
}

export async function loadCommandMetrics(
  supabase: SupabaseClient,
  medianReplyMinutes: number | null,
): Promise<OsCommandMetrics> {
  const [contactsRes, dealsRes, appointmentsRes, activitiesRes] =
    await Promise.all([
      supabase
        .from("contacts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase
        .from("deals")
        .select("id, value, status")
        .eq("status", "won"),
      supabase
        .from("appointments")
        .select("*, contacts(name)")
        .eq("status", "scheduled")
        .order("scheduled_at", { ascending: true })
        .limit(100),
      supabase
        .from("business_activities")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const contacts = (contactsRes.data ?? []) as Contact[];
  const wonDeals = (dealsRes.data ?? []) as { value: number }[];
  const wonDealsValue = wonDeals.reduce(
    (sum, d) => sum + (Number(d.value) || 0),
    0,
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const appointments = ((appointmentsRes.data ?? []) as any[]).map((a) => ({
    ...a,
    contact_name: a.contacts?.name ?? null,
  })) as (Appointment & { contact_name?: string | null })[];

  const activities = (activitiesRes.data ?? []) as BusinessActivity[];

  return computeCommandMetrics({
    contacts,
    wonDealsValue,
    wonDealsCount: wonDeals.length,
    appointments,
    activities,
    medianReplyMinutes,
  });
}
