import type { Appointment, BusinessActivity, Contact, Invoice } from "@/types";
import { isConvertedStatus, isLostStatus } from "./os-metrics";

export type ReportPeriod = "daily" | "weekly" | "monthly" | "custom";

export interface ReportSummary {
  fromIso: string;
  toIso: string;
  enquiriesReceived: number;
  customersAdded: number;
  dealsConverted: number;
  lostLeads: number;
  appointmentsBooked: number;
  revenueCollected: number;
  pendingPayments: number;
  conversionRate: number | null;
  teamActivitiesCount: number;
  topServices: { name: string; count: number; revenue: number }[];
  topSources: { name: string; count: number; converted: number }[];
  locationBreakdown: { location: string; enquiries: number; revenue: number }[];
  dailySeries: { date: string; enquiries: number; revenue: number }[];
}

export function defaultRangeForPeriod(
  period: ReportPeriod,
  now = new Date(),
): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  const d = new Date(now);
  if (period === "daily") {
    return { from: to, to };
  }
  if (period === "weekly") {
    d.setDate(d.getDate() - 6);
    return { from: d.toISOString().slice(0, 10), to };
  }
  if (period === "monthly") {
    d.setDate(1);
    return { from: d.toISOString().slice(0, 10), to };
  }
  d.setDate(d.getDate() - 29);
  return { from: d.toISOString().slice(0, 10), to };
}

/**
 * Computes Daily, Weekly, Monthly, or Custom date-range business reports
 * strictly from actual contacts, invoices, appointments, and activities.
 * Supports optional branch/location filtering for multi-location businesses.
 */
export function computeBusinessReport(params: {
  contacts: Contact[];
  invoices: Invoice[];
  appointments: Appointment[];
  activities: BusinessActivity[];
  fromDate: string;
  toDate: string;
  locationFilter?: string | null;
}): ReportSummary {
  const fromTs = new Date(`${params.fromDate}T00:00:00.000Z`).getTime();
  const toTs = new Date(`${params.toDate}T23:59:59.999Z`).getTime();
  const locFilter = params.locationFilter?.trim().toLowerCase() || null;

  const inRange = (iso?: string | null) => {
    if (!iso) return false;
    const ts = new Date(iso).getTime();
    return !Number.isNaN(ts) && ts >= fromTs && ts <= toTs;
  };

  const filteredContacts = params.contacts.filter((c) => {
    if (locFilter && (c.location ?? "").trim().toLowerCase() !== locFilter) {
      return false;
    }
    return inRange(c.enquiry_date || c.created_at);
  });

  const contactIdsInScope = new Set(filteredContacts.map((c) => c.id));

  let dealsConverted = 0;
  let lostLeads = 0;
  let contactPaid = 0;
  let contactPending = 0;

  const serviceMap = new Map<string, { count: number; revenue: number }>();
  const sourceMap = new Map<string, { count: number; converted: number }>();
  const locationMap = new Map<string, { enquiries: number; revenue: number }>();
  const dayMap = new Map<string, { enquiries: number; revenue: number }>();

  for (const c of filteredContacts) {
    const status = c.lead_status ?? "New";
    const converted = isConvertedStatus(status);
    const lost = isLostStatus(status);
    if (converted) dealsConverted++;
    if (lost) lostLeads++;

    const paid = Number(c.amount_paid ?? 0) || 0;
    const est = Number(c.estimated_value ?? 0) || 0;
    contactPaid += paid;
    if (!lost && est > paid) contactPending += est - paid;

    const svcName = c.interested_service?.trim() || "Unspecified";
    const svc = serviceMap.get(svcName) ?? { count: 0, revenue: 0 };
    svc.count += 1;
    svc.revenue += paid;
    serviceMap.set(svcName, svc);

    const srcName = c.lead_source?.trim() || "Direct / WhatsApp";
    const src = sourceMap.get(srcName) ?? { count: 0, converted: 0 };
    src.count += 1;
    if (converted) src.converted += 1;
    sourceMap.set(srcName, src);

    const locName = c.location?.trim() || "Primary Location";
    const loc = locationMap.get(locName) ?? { enquiries: 0, revenue: 0 };
    loc.enquiries += 1;
    loc.revenue += paid;
    locationMap.set(locName, loc);

    const dayKey = (c.enquiry_date || c.created_at).slice(0, 10);
    const day = dayMap.get(dayKey) ?? { enquiries: 0, revenue: 0 };
    day.enquiries += 1;
    day.revenue += paid;
    dayMap.set(dayKey, day);
  }

  const filteredInvoices = params.invoices.filter((inv) => {
    if (!inRange(inv.issue_date || inv.created_at)) return false;
    if (locFilter && inv.contact_id && !contactIdsInScope.has(inv.contact_id)) {
      return false;
    }
    return inv.status !== "cancelled";
  });

  const invoiceCollected = filteredInvoices.reduce(
    (s, i) => s + (Number(i.amount_paid) || 0),
    0,
  );
  const invoicePending = filteredInvoices.reduce(
    (s, i) =>
      s + Math.max(0, (Number(i.total_amount) || 0) - (Number(i.amount_paid) || 0)),
    0,
  );

  const revenueCollected =
    invoiceCollected > 0 ? invoiceCollected : contactPaid;
  const pendingPayments =
    invoicePending > 0 ? invoicePending : contactPending;

  const appointmentsBooked = params.appointments.filter((a) => {
    if (!inRange(a.scheduled_at)) return false;
    if (locFilter && (a.location ?? "").trim().toLowerCase() !== locFilter) {
      return false;
    }
    return true;
  }).length;

  const teamActivitiesCount = params.activities.filter((a) =>
    inRange(a.created_at),
  ).length;

  const conversionRate =
    filteredContacts.length > 0
      ? Math.min(1, dealsConverted / filteredContacts.length)
      : null;

  return {
    fromIso: params.fromDate,
    toIso: params.toDate,
    enquiriesReceived: filteredContacts.length,
    customersAdded: dealsConverted,
    dealsConverted,
    lostLeads,
    appointmentsBooked,
    revenueCollected,
    pendingPayments,
    conversionRate,
    teamActivitiesCount,
    topServices: Array.from(serviceMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.revenue - a.revenue || b.count - a.count)
      .slice(0, 6),
    topSources: Array.from(sourceMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    locationBreakdown: Array.from(locationMap.entries())
      .map(([location, v]) => ({ location, ...v }))
      .sort((a, b) => b.enquiries - a.enquiries),
    dailySeries: Array.from(dayMap.entries())
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}
