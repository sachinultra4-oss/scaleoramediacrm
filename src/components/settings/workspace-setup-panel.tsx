"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  Check,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { CURRENCIES } from "@/lib/currency";
import {
  INDUSTRY_IDS,
  INDUSTRY_TEMPLATES,
  type IndustryId,
} from "@/lib/scaleora/industries";
import { applyWorkspaceSetup } from "@/lib/scaleora/workspace-setup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SettingsPanelHead } from "./settings-panel-head";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Madrid",
  "America/Sao_Paulo",
  "Asia/Seoul",
  "Asia/Singapore",
];

export function WorkspaceSetupPanel() {
  const supabase = createClient();
  const {
    user,
    accountId,
    account,
    canEditSettings,
    profileLoading,
    refreshProfile,
  } = useAuth();

  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState<IndustryId>("general");
  const [currency, setCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("UTC");
  const [description, setDescription] = useState("");
  const [leadStatuses, setLeadStatuses] = useState<string[]>([]);
  const [newStatus, setNewStatus] = useState("");
  const [seedDefaults, setSeedDefaults] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!account) return;
    setBusinessName(account.name);
    setIndustry(account.industry);
    setCurrency(account.default_currency);
    setTimezone(account.timezone || "UTC");
    setDescription(account.business_description ?? "");
    setLeadStatuses(account.lead_statuses);
  }, [account]);

  const handleSelectIndustry = (next: IndustryId) => {
    setIndustry(next);
    const tpl = INDUSTRY_TEMPLATES[next];
    if (!account?.onboarding_completed) {
      setCurrency(tpl.defaultCurrency);
      setLeadStatuses([...tpl.leadStatuses]);
      setSeedDefaults(true);
    }
  };

  const addStatus = () => {
    const trimmed = newStatus.trim();
    if (!trimmed) return;
    if (leadStatuses.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Status already exists");
      return;
    }
    setLeadStatuses((prev) => [...prev, trimmed]);
    setNewStatus("");
  };

  const removeStatus = (target: string) => {
    if (leadStatuses.length <= 2) {
      toast.error("Keep at least 2 lead statuses");
      return;
    }
    setLeadStatuses((prev) => prev.filter((s) => s !== target));
  };

  const handleSave = async () => {
    if (!accountId || !user?.id) return;
    if (!businessName.trim()) {
      toast.error("Business name is required");
      return;
    }
    setSaving(true);
    const res = await applyWorkspaceSetup(supabase, {
      accountId,
      userId: user.id,
      businessName,
      industry,
      defaultCurrency: currency,
      timezone,
      businessDescription: description,
      seedIndustryDefaults: seedDefaults,
    });

    if (res.error) {
      toast.error(res.error);
      setSaving(false);
      return;
    }

    // Persist custom lead statuses if edited
    await supabase
      .from("accounts")
      .update({ lead_statuses: leadStatuses })
      .eq("id", accountId);

    await refreshProfile();
    setSaving(false);
    setSeedDefaults(false);
    toast.success("Business workspace updated");
  };

  return (
    <section className="max-w-4xl space-y-6 animate-in fade-in-50 duration-200">
      <SettingsPanelHead
        title="Business & Industry Setup"
        description="Configure your business identity, industry template, currency, timezone, and custom lead lifecycle stages."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4 text-primary" />
            Business Profile
          </CardTitle>
          <CardDescription>
            This powers your Scaleora OS workspace branding, reports, and defaults.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ws-name">Business Name</Label>
              <Input
                id="ws-name"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                disabled={!canEditSettings || profileLoading}
                placeholder="e.g. Aura Dental Studio"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-currency">Default Currency</Label>
              <select
                id="ws-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                disabled={!canEditSettings || profileLoading}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.label} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ws-timezone" className="flex items-center gap-1.5">
                <Globe className="size-3.5 text-muted-foreground" />
                Time Zone
              </Label>
              <select
                id="ws-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                disabled={!canEditSettings || profileLoading}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-desc">Business Description</Label>
              <Textarea
                id="ws-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canEditSettings || profileLoading}
                placeholder="Short summary of your services or brand..."
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" />
            Industry Template
          </CardTitle>
          <CardDescription>
            Choose a template to tailor custom fields, pipeline stages, and lead statuses for your business type.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INDUSTRY_IDS.map((id) => {
              const tpl = INDUSTRY_TEMPLATES[id];
              const active = industry === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!canEditSettings || profileLoading}
                  onClick={() => handleSelectIndustry(id)}
                  className={cn(
                    "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all",
                    active
                      ? "border-primary bg-primary-soft ring-1 ring-primary/40"
                      : "border-border bg-card hover:border-primary/40 hover:bg-muted/40",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {tpl.name}
                    </span>
                    {active && <Check className="size-4 text-primary" />}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tpl.tagline}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    <Badge variant="secondary" className="text-[10px]">
                      {tpl.customerLabel}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {tpl.defaultCurrency}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={seedDefaults}
              onChange={(e) => setSeedDefaults(e.target.checked)}
              disabled={!canEditSettings}
              className="rounded border-border"
            />
            Also add missing industry custom fields & default pipeline stages on save
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Custom Lead Statuses</CardTitle>
          <CardDescription>
            Customize the stages every enquiry moves through in Leads & Customers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {leadStatuses.map((status) => (
              <span
                key={status}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground"
              >
                {status}
                {canEditSettings && (
                  <button
                    type="button"
                    onClick={() => removeStatus(status)}
                    aria-label={`Remove ${status}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          {canEditSettings && (
            <div className="flex max-w-sm gap-2">
              <Input
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addStatus();
                  }
                }}
                placeholder="Add custom status..."
              />
              <Button type="button" variant="outline" onClick={addStatus}>
                <Plus className="mr-1 size-4" />
                Add
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={!canEditSettings || saving || profileLoading}
        >
          {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
          Save Workspace Configuration
        </Button>
      </div>
    </section>
  );
}
