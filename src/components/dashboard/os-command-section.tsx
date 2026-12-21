"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Gauge,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { formatCurrency } from "@/lib/currency";
import { getIndustryTemplate } from "@/lib/scaleora/industries";
import type { OsCommandMetrics } from "@/lib/scaleora/os-metrics";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function useAnimatedNumber(target: number, durationMs = 550): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const from = display;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (target - from) * eased);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return display;
}

function AnimatedStatCard({
  label,
  value,
  isCurrency,
  isPercent,
  currency,
  hint,
  icon: Icon,
  accentClass,
}: {
  label: string;
  value: number | null;
  isCurrency?: boolean;
  isPercent?: boolean;
  currency: string;
  hint: string;
  icon: typeof Users;
  accentClass: string;
}) {
  const animated = useAnimatedNumber(value ?? 0);
  let formatted = "—";
  if (value !== null) {
    if (isCurrency) {
      formatted = formatCurrency(Math.round(animated), currency);
    } else if (isPercent) {
      formatted = `${Math.round(animated * 100)}%`;
    } else {
      formatted = Math.round(animated).toLocaleString();
    }
  }

  return (
    <Card className="glass-card border-border/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted-foreground">
              {label}
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {formatted}
            </p>
          </div>
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              accentClass,
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-2 truncate text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

const WIDGET_LABELS: Record<string, string> = {
  kpis: "Business KPIs (8 cards)",
  health: "Business Health Scorecard",
  revenue_chart: "6-Month Growth Chart",
  activity: "Live Business Activity",
  followups: "Follow-ups & Appointments",
};

export function OsCommandSection({
  metrics,
  currency,
}: {
  metrics: OsCommandMetrics | null;
  currency: string;
}) {
  const supabase = createClient();
  const { account, accountId, canEditSettings, refreshProfile } = useAuth();
  const industry = getIndustryTemplate(account?.industry);

  const [widgets, setWidgets] = useState<string[]>([
    "kpis",
    "health",
    "revenue_chart",
    "activity",
    "followups",
  ]);

  useEffect(() => {
    if (account?.dashboard_widgets?.length) {
      setWidgets(account.dashboard_widgets);
    }
  }, [account?.dashboard_widgets]);

  const toggleWidget = async (id: string) => {
    const next = widgets.includes(id)
      ? widgets.filter((w) => w !== id)
      : [...widgets, id];
    setWidgets(next);
    if (accountId && canEditSettings) {
      await supabase
        .from("accounts")
        .update({ dashboard_widgets: next })
        .eq("id", accountId);
      await refreshProfile();
    }
  };

  const hasWidget = (id: string) => widgets.includes(id);

  return (
    <section className="space-y-5">
      {/* Command Centre Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Business Command Centre
            </h2>
            <Badge variant="secondary" className="text-[11px]">
              {industry.name}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Live metrics calculated directly from your recorded leads, customers, payments, and appointments.
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" size="sm" className="gap-1.5" />}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize widgets
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {Object.entries(WIDGET_LABELS).map(([id, label]) => (
              <DropdownMenuCheckboxItem
                key={id}
                checked={hasWidget(id)}
                onCheckedChange={() => toggleWidget(id)}
              >
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 8 Core Business KPIs */}
      {hasWidget("kpis") && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <AnimatedStatCard
            label="Enquiries Today"
            value={metrics?.enquiriesToday ?? 0}
            currency={currency}
            hint="New inbound leads recorded today"
            icon={UserPlus}
            accentClass="bg-violet-500/15 text-violet-400"
          />
          <AnimatedStatCard
            label="Enquiries This Month"
            value={metrics?.enquiriesThisMonth ?? 0}
            currency={currency}
            hint="Total leads captured this month"
            icon={TrendingUp}
            accentClass="bg-cyan-500/15 text-cyan-400"
          />
          <AnimatedStatCard
            label={`New ${industry.customerLabel}`}
            value={metrics?.newCustomers ?? 0}
            currency={currency}
            hint="Converted this month"
            icon={UserCheck}
            accentClass="bg-emerald-500/15 text-emerald-400"
          />
          <AnimatedStatCard
            label={`Active ${industry.customerLabel}`}
            value={metrics?.activeCustomers ?? 0}
            currency={currency}
            hint="Non-lost leads & active accounts"
            icon={Users}
            accentClass="bg-blue-500/15 text-blue-400"
          />
          <AnimatedStatCard
            label="Total Revenue"
            value={metrics?.totalRevenue ?? 0}
            isCurrency
            currency={currency}
            hint="Recorded payments & won deals"
            icon={DollarSign}
            accentClass="bg-emerald-500/15 text-emerald-400"
          />
          <AnimatedStatCard
            label="Pending Payments"
            value={metrics?.pendingPayments ?? 0}
            isCurrency
            currency={currency}
            hint="Estimated value minus paid amounts"
            icon={Wallet}
            accentClass="bg-amber-500/15 text-amber-400"
          />
          <AnimatedStatCard
            label="Conversion Rate"
            value={metrics?.conversionRate ?? null}
            isPercent
            currency={currency}
            hint="Converted vs total recorded leads"
            icon={CheckCircle2}
            accentClass="bg-primary-soft text-primary"
          />
          <AnimatedStatCard
            label="Upcoming Appointments"
            value={metrics?.upcomingAppointments ?? 0}
            currency={currency}
            hint={`${metrics?.followUpsDueCount ?? 0} follow-ups due in 7 days`}
            icon={CalendarClock}
            accentClass="bg-rose-500/15 text-rose-400"
          />
        </div>
      )}

      {/* Charts + Health Scorecard */}
      {(hasWidget("revenue_chart") || hasWidget("health")) && (
        <div className="grid gap-4 lg:grid-cols-3">
          {hasWidget("revenue_chart") && (
            <Card className={cn("glass-card", hasWidget("health") ? "lg:col-span-2" : "lg:col-span-3")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Enquiry & Revenue Growth (6 Months)
                </CardTitle>
                <CardDescription>
                  Monthly enquiry volume and collected revenue from actual records
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics?.monthlySeries ?? []}>
                    <defs>
                      <linearGradient id="scaleoraEnq" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "0.75rem",
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="enquiries"
                      name="Enquiries"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#scaleoraEnq)"
                    />
                    <Area
                      type="monotone"
                      dataKey="converted"
                      name="Converted"
                      stroke="#06b6d4"
                      strokeWidth={2}
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {hasWidget("health") && (
            <Card className="glass-card scaleora-gradient-border">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Gauge className="size-4 text-primary" />
                  Business Health Scorecard
                </CardTitle>
                <CardDescription>
                  Derived from response speed, collections, follow-ups, and conversion
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-baseline justify-between rounded-xl border border-border bg-card-2 p-3.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Overall Score
                  </span>
                  <span className="text-3xl font-bold tabular-nums text-foreground">
                    {metrics?.healthScore.overall ?? 0}
                    <span className="text-sm font-normal text-muted-foreground">
                      /100
                    </span>
                  </span>
                </div>

                {[
                  {
                    label: "Lead Conversion",
                    score: metrics?.healthScore.conversionScore ?? 0,
                  },
                  {
                    label: "Payment Collection",
                    score: metrics?.healthScore.collectionScore ?? 0,
                  },
                  {
                    label: "Follow-up Discipline",
                    score: metrics?.healthScore.followUpScore ?? 0,
                  },
                  {
                    label: "Response Speed",
                    score: metrics?.healthScore.responseScore ?? 0,
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {row.score}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-500"
                        style={{ width: `${row.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Live Business Activity & Follow-ups */}
      {(hasWidget("activity") || hasWidget("followups")) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {hasWidget("activity") && (
            <Card className="glass-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Activity className="size-4 text-primary" />
                    Latest Enquiries & Activity
                  </CardTitle>
                  <CardDescription>
                    Real-time stream of new leads and team actions
                  </CardDescription>
                </div>
                <Link
                  href="/contacts"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  View all <ArrowUpRight className="size-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {metrics?.latestEnquiries.length ? (
                  metrics.latestEnquiries.map((c) => (
                    <Link
                      key={c.id}
                      href={`/contacts?contact=${encodeURIComponent(c.id)}`}
                      className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {c.name || c.phone}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.interested_service || c.company || c.phone}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        {c.lead_status || "New"}
                      </Badge>
                    </Link>
                  ))
                ) : (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No enquiries recorded yet. Add your first lead to see live activity.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {hasWidget("followups") && (
            <Card className="glass-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock className="size-4 text-amber-400" />
                    Smart Reminders & Appointments
                  </CardTitle>
                  <CardDescription>
                    Pending follow-ups and scheduled bookings
                  </CardDescription>
                </div>
                <Link
                  href="/appointments"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Schedule <ArrowUpRight className="size-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {metrics?.upcomingAppointmentsList.map((apt) => (
                  <div
                    key={apt.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {apt.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {apt.contact_name ? `${apt.contact_name} · ` : ""}
                        {new Date(apt.scheduled_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge className="shrink-0 bg-cyan-500/15 text-cyan-400">
                      Appointment
                    </Badge>
                  </div>
                ))}

                {metrics?.followUpsDue.map((c) => (
                  <Link
                    key={c.id}
                    href={`/contacts?contact=${encodeURIComponent(c.id)}`}
                    className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-muted/30"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        Follow up: {c.name || c.phone}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        Due {new Date(c.follow_up_at!).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-amber-400">
                      <Eye className="size-3" />
                      Open
                    </span>
                  </Link>
                ))}

                {!metrics?.upcomingAppointmentsList.length &&
                  !metrics?.followUpsDue.length && (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No upcoming appointments or follow-ups due in the next 7 days.
                    </p>
                  )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </section>
  );
}
