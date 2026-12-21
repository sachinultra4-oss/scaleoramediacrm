"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, Loader2, Plus, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { MembersTab } from "@/components/settings/members-tab";
import type { AccountRoleConfig, BusinessActivity } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ALL_MODULES = [
  "overview",
  "leads",
  "conversations",
  "appointments",
  "invoices",
  "reports",
  "team",
  "settings",
];

export default function TeamPage() {
  const supabase = createClient();
  const { accountId, canManageMembers } = useAuth();

  const [roleConfigs, setRoleConfigs] = useState<AccountRoleConfig[]>([]);
  const [activities, setActivities] = useState<BusinessActivity[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(true);

  const [roleName, setRoleName] = useState("");
  const [baseRole, setBaseRole] = useState<"admin" | "agent" | "viewer">("agent");
  const [selectedModules, setSelectedModules] = useState<string[]>([
    "overview",
    "leads",
    "conversations",
  ]);
  const [savingRole, setSavingRole] = useState(false);

  const loadExtra = useCallback(async () => {
    if (!accountId) return;
    setLoadingExtra(true);
    const [rolesRes, actRes] = await Promise.all([
      supabase
        .from("account_role_configs")
        .select("*")
        .eq("account_id", accountId)
        .order("created_at", { ascending: true }),
      supabase
        .from("business_activities")
        .select("*")
        .eq("account_id", accountId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    setRoleConfigs((rolesRes.data ?? []) as AccountRoleConfig[]);
    setActivities((actRes.data ?? []) as BusinessActivity[]);
    setLoadingExtra(false);
  }, [accountId, supabase]);

  useEffect(() => {
    loadExtra();
  }, [loadExtra]);

  const toggleModule = (mod: string) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod],
    );
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !roleName.trim()) return;
    setSavingRole(true);
    const { error } = await supabase.from("account_role_configs").insert({
      account_id: accountId,
      name: roleName.trim(),
      base_role: baseRole,
      permissions: selectedModules,
    });
    setSavingRole(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Custom role created");
    setRoleName("");
    loadExtra();
  };

  return (
    <div className="space-y-8">
      <MembersTab />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" />
              Custom Team Roles & Permissions
            </CardTitle>
            <CardDescription>
              Define business roles such as Manager, Salesperson, or Accountant with tailored module access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingExtra ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : roleConfigs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Default Owner, Admin, Agent, and Viewer roles are active. Create custom role profiles below.
              </p>
            ) : (
              <div className="space-y-2">
                {roleConfigs.map((rc) => (
                  <div
                    key={rc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card-2 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {rc.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Base tier: {rc.base_role}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rc.permissions.map((p) => (
                        <Badge key={p} variant="secondary" className="text-[10px]">
                          {p}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canManageMembers && (
              <form onSubmit={handleCreateRole} className="space-y-3 border-t border-border pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="role-name">Role Name</Label>
                    <Input
                      id="role-name"
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="e.g. Salesperson, Accountant"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="role-base">Base Access Tier</Label>
                    <select
                      id="role-base"
                      value={baseRole}
                      onChange={(e) =>
                        setBaseRole(e.target.value as "admin" | "agent" | "viewer")
                      }
                      className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground"
                    >
                      <option value="admin">Admin</option>
                      <option value="agent">Agent</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ALL_MODULES.map((mod) => {
                    const active = selectedModules.includes(mod);
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => toggleModule(mod)}
                        className={`rounded-full border px-2.5 py-1 text-xs capitalize transition-colors ${
                          active
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {mod}
                      </button>
                    );
                  })}
                </div>

                <Button type="submit" size="sm" disabled={savingRole || !roleName.trim()}>
                  {savingRole ? (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  ) : (
                    <Plus className="mr-1.5 size-3.5" />
                  )}
                  Add Custom Role
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" />
              Team Activity Audit Log
            </CardTitle>
            <CardDescription>
              Recent actions recorded across leads, appointments, and workspace settings
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {activities.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No audit events recorded yet.
              </p>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {act.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {new Date(act.created_at).toLocaleString()}
                    </span>
                  </div>
                  {act.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {act.description}
                    </p>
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
