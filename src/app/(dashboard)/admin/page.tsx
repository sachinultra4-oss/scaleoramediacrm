"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  Building2,
  CheckCircle2,
  Crown,
  Loader2,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanId,
  type SubscriptionStatus,
} from "@/lib/scaleora/super-admin";
import type { BusinessActivity } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface WorkspaceRow {
  id: string;
  name: string;
  industry: string;
  default_currency: string;
  onboarding_completed: boolean;
  subscription_plan: SubscriptionPlanId;
  subscription_status: SubscriptionStatus;
  member_count: number;
  contact_count: number;
  created_at: string;
}

export default function SuperAdminPage() {
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [activities, setActivities] = useState<BusinessActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/workspaces");
    if (res.status === 403 || res.status === 401) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    if (!res.ok) {
      toast.error("Failed to load platform workspaces");
      setLoading(false);
      return;
    }
    const data = await res.json();
    setWorkspaces(data.workspaces ?? []);
    setTotalUsers(data.totalUsers ?? 0);
    setActivities(data.recentActivities ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  const updateWorkspace = async (
    accountId: string,
    patch: { subscription_plan?: string; subscription_status?: string },
  ) => {
    const res = await fetch("/api/admin/workspaces", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId, ...patch }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || "Update failed");
      return;
    }
    toast.success("Workspace subscription updated");
    loadWorkspaces();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <Card className="mx-auto mt-10 max-w-lg glass-card">
        <CardHeader className="items-center text-center">
          <ShieldAlert className="size-10 text-amber-400" />
          <CardTitle>Scaleora Super Admin Restricted</CardTitle>
          <CardDescription>
            This private control panel is restricted to Scaleora Media platform administrators listed in{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
              SCALEORA_SUPER_ADMIN_EMAILS
            </code>
            .
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const activeCount = workspaces.filter(
    (w) => w.subscription_status !== "suspended",
  ).length;
  const suspendedCount = workspaces.filter(
    (w) => w.subscription_status === "suspended",
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Crown className="size-5 text-amber-400" />
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Scaleora Media — Platform Super Admin
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Monitor registered client businesses, manage subscription tiers, and inspect platform-wide activity.
        </p>
      </div>

      {/* Platform KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Registered Businesses</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
              {workspaces.length}
            </p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Workspaces</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
              {activeCount}
            </p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Suspended</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-400">
              {suspendedCount}
            </p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Platform Users</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
              {totalUsers}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Registered Businesses */}
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4 text-primary" />
            Client Workspaces ({workspaces.length})
          </CardTitle>
          <CardDescription>
            Upgrade plans or activate/suspend business access
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {workspaces.map((ws) => (
            <div
              key={ws.id}
              className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">{ws.name}</span>
                  <Badge variant="outline" className="text-[11px] capitalize">
                    {ws.industry.replace("_", " ")}
                  </Badge>
                  <Badge
                    variant={
                      ws.subscription_status === "suspended"
                        ? "destructive"
                        : "default"
                    }
                    className="text-[11px] capitalize"
                  >
                    {ws.subscription_status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" /> {ws.member_count} members
                  </span>
                  <span>{ws.contact_count} leads/customers</span>
                  <span>{ws.default_currency}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={ws.subscription_plan}
                  onChange={(e) =>
                    updateWorkspace(ws.id, { subscription_plan: e.target.value })
                  }
                  className="h-8 rounded-md border border-border bg-muted px-2 text-xs text-foreground"
                >
                  {Object.values(SUBSCRIPTION_PLANS).map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} (${plan.monthlyPriceUsd}/mo)
                    </option>
                  ))}
                </select>

                {ws.subscription_status === "suspended" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateWorkspace(ws.id, { subscription_status: "active" })
                    }
                  >
                    Activate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      updateWorkspace(ws.id, { subscription_status: "suspended" })
                    }
                    className="text-destructive hover:text-destructive"
                  >
                    Suspend
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Subscription Plans + Platform Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-base">Subscription Tiers</CardTitle>
            <CardDescription>
              Commercial SaaS plans offered by Scaleora Media
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {Object.values(SUBSCRIPTION_PLANS).map((plan) => (
              <div
                key={plan.id}
                className="rounded-xl border border-border bg-card-2 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{plan.name}</span>
                  <span className="text-sm font-bold text-primary">
                    ${plan.monthlyPriceUsd}/mo · ₹{plan.monthlyPriceInr}/mo
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Up to {plan.maxTeamSeats} team seats · {plan.maxLocations} location(s)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {plan.features.map((f) => (
                    <span
                      key={f}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                    >
                      <CheckCircle2 className="size-3 text-emerald-400" />
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" />
              Platform-Wide Activity
            </CardTitle>
            <CardDescription>
              Latest recorded events across all Scaleora OS tenants
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {activities.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No platform activity recorded yet.
              </p>
            ) : (
              activities.slice(0, 10).map((act) => (
                <div key={act.id} className="py-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-foreground">{act.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {new Date(act.created_at).toLocaleString()}
                    </span>
                  </div>
                  {act.description && (
                    <p className="text-muted-foreground">{act.description}</p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
