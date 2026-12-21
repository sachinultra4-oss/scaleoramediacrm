"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Loader2,
  MapPin,
  Printer,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { formatCurrency } from "@/lib/currency";
import {
  computeBusinessReport,
  defaultRangeForPeriod,
  type ReportPeriod,
} from "@/lib/scaleora/reports";
import type { Appointment, BusinessActivity, Contact, Invoice } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ReportsPage() {
  const supabase = createClient();
  const { accountId, defaultCurrency } = useAuth();

  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const initialRange = useMemo(() => defaultRangeForPeriod("monthly"), []);
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [locationFilter, setLocationFilter] = useState<string>("");

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [activities, setActivities] = useState<BusinessActivity[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    const [cRes, invRes, aptRes, actRes] = await Promise.all([
      supabase.from("contacts").select("*").eq("account_id", accountId).limit(2000),
      supabase.from("invoices").select("*").eq("account_id", accountId).limit(2000),
      supabase.from("appointments").select("*").eq("account_id", accountId).limit(1000),
      supabase
        .from("business_activities")
        .select("*")
        .eq("account_id", accountId)
        .limit(1000),
    ]);
    setContacts((cRes.data ?? []) as Contact[]);
    setInvoices((invRes.data ?? []) as Invoice[]);
    setAppointments((aptRes.data ?? []) as Appointment[]);
    setActivities((actRes.data ?? []) as BusinessActivity[]);
    setLoading(false);
  }, [accountId, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePeriodChange = (next: ReportPeriod) => {
    setPeriod(next);
    if (next !== "custom") {
      const r = defaultRangeForPeriod(next);
      setFromDate(r.from);
      setToDate(r.to);
    }
  };

  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      if (c.location?.trim()) set.add(c.location.trim());
    }
    for (const a of appointments) {
      if (a.location?.trim()) set.add(a.location.trim());
    }
    return Array.from(set).sort();
  }, [contacts, appointments]);

  const report = useMemo(
    () =>
      computeBusinessReport({
        contacts,
        invoices,
        appointments,
        activities,
        fromDate,
        toDate,
        locationFilter: locationFilter || null,
      }),
    [contacts, invoices, appointments, activities, fromDate, toDate, locationFilter],
  );

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Period", `${report.fromIso} to ${report.toIso}`],
      ["Branch / Location", locationFilter || "All Locations"],
      ["Enquiries Received", String(report.enquiriesReceived)],
      ["Customers Converted", String(report.dealsConverted)],
      ["Lost Leads", String(report.lostLeads)],
      ["Appointments Booked", String(report.appointmentsBooked)],
      ["Revenue Collected", String(report.revenueCollected)],
      ["Pending Payments", String(report.pendingPayments)],
      [
        "Conversion Rate",
        report.conversionRate == null
          ? "N/A"
          : `${Math.round(report.conversionRate * 100)}%`,
      ],
      ["Team Activities", String(report.teamActivitiesCount)],
      [],
      ["Top Services / Products", "Enquiries", "Revenue"],
      ...report.topServices.map((s) => [s.name, String(s.count), String(s.revenue)]),
      [],
      ["Lead Source", "Enquiries", "Converted"],
      ...report.topSources.map((s) => [s.name, String(s.count), String(s.converted)]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scaleora-report-${report.fromIso}-to-${report.toIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Analytics & Reports
          </h2>
          <p className="text-sm text-muted-foreground">
            Daily, weekly, and monthly business intelligence across revenue, leads, services, and locations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="mr-1.5 size-4" />
            Export Excel / CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 size-4" />
            Print / PDF
          </Button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {(["daily", "weekly", "monthly", "custom"] as const).map((p) => (
          <Button
            key={p}
            size="sm"
            variant={period === p ? "default" : "outline"}
            onClick={() => handlePeriodChange(p)}
            className="capitalize"
          >
            {p}
          </Button>
        ))}

        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPeriod("custom");
              setFromDate(e.target.value);
            }}
            className="h-8 w-36 text-xs"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPeriod("custom");
              setToDate(e.target.value);
            }}
            className="h-8 w-36 text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <MapPin className="size-3.5 text-muted-foreground" />
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            aria-label="Filter by business location"
            className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
          >
            <option value="">All Locations (Combined)</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-14">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Enquiries Received", value: report.enquiriesReceived.toLocaleString() },
              { label: "Customers Converted", value: report.dealsConverted.toLocaleString() },
              {
                label: "Revenue Collected",
                value: formatCurrency(report.revenueCollected, defaultCurrency),
              },
              {
                label: "Pending Payments",
                value: formatCurrency(report.pendingPayments, defaultCurrency),
              },
              { label: "Appointments Booked", value: report.appointmentsBooked.toLocaleString() },
              {
                label: "Conversion Rate",
                value:
                  report.conversionRate == null
                    ? "—"
                    : `${Math.round(report.conversionRate * 100)}%`,
              },
              { label: "Lost Leads", value: report.lostLeads.toLocaleString() },
              { label: "Team Activities", value: report.teamActivitiesCount.toLocaleString() },
            ].map((item) => (
              <Card key={item.label} className="glass-card">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {item.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="size-4 text-primary" />
                  Daily Enquiries Trend
                </CardTitle>
                <CardDescription>
                  Enquiries captured per day in selected range
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {report.dailySeries.length === 0 ? (
                  <p className="py-12 text-center text-xs text-muted-foreground">
                    No enquiries in this date range.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="date" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--popover)",
                          borderColor: "var(--border)",
                          borderRadius: "0.75rem",
                          color: "var(--popover-foreground)",
                        }}
                      />
                      <Bar dataKey="enquiries" name="Enquiries" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-base">
                  Best-Performing Services & Lead Sources
                </CardTitle>
                <CardDescription>
                  Top offerings by revenue and channels driving enquiries
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Services / Products
                  </p>
                  {report.topServices.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No service data yet.</p>
                  ) : (
                    report.topServices.map((s) => (
                      <div key={s.name} className="flex justify-between text-xs">
                        <span className="truncate text-foreground">{s.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                          {s.count} · {formatCurrency(s.revenue, defaultCurrency)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Lead Sources
                  </p>
                  {report.topSources.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No source data yet.</p>
                  ) : (
                    report.topSources.map((s) => (
                      <div key={s.name} className="flex justify-between text-xs">
                        <span className="truncate text-foreground">{s.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                          {s.count} ({s.converted} won)
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="size-4 text-primary" />
                Multi-Location Performance
              </CardTitle>
              <CardDescription>
                Enquiries and collected revenue grouped by customer branch/location
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {report.locationBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No location records in this range.
                </p>
              ) : (
                report.locationBreakdown.map((loc) => (
                  <div key={loc.location} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium text-foreground">{loc.location}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {loc.enquiries} enquiries ·{" "}
                      <strong className="text-foreground">
                        {formatCurrency(loc.revenue, defaultCurrency)}
                      </strong>
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
