"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, Check, Loader2, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  INDUSTRY_IDS,
  INDUSTRY_TEMPLATES,
  type IndustryId,
} from "@/lib/scaleora/industries";
import { applyWorkspaceSetup } from "@/lib/scaleora/workspace-setup";
import { CURRENCIES } from "@/lib/currency";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "scaleora.onboarding.dismissed";

export function OnboardingDialog({ onCompleted }: { onCompleted?: () => void }) {
  const supabase = createClient();
  const { user, account, accountId, profileLoading, canEditSettings, refreshProfile } =
    useAuth();

  const [open, setOpen] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState<IndustryId>("general");
  const [currency, setCurrency] = useState("USD");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profileLoading || !account || !canEditSettings) return;
    if (account.onboarding_completed) {
      setOpen(false);
      return;
    }
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // Ignore
    }
    setBusinessName(account.name || "");
    setIndustry(account.industry || "general");
    setCurrency(account.default_currency || "USD");
    setOpen(true);
  }, [account, profileLoading, canEditSettings]);

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
    setOpen(false);
  };

  const handlePickIndustry = (id: IndustryId) => {
    setIndustry(id);
    setCurrency(INDUSTRY_TEMPLATES[id].defaultCurrency);
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !user?.id) return;
    if (!businessName.trim()) {
      toast.error("Please enter your business name");
      return;
    }
    setSaving(true);
    const tz =
      typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
        : "UTC";

    const res = await applyWorkspaceSetup(supabase, {
      accountId,
      userId: user.id,
      businessName,
      industry,
      defaultCurrency: currency,
      timezone: tz,
      seedIndustryDefaults: true,
    });

    if (res.error) {
      toast.error(res.error);
      setSaving(false);
      return;
    }

    await refreshProfile();
    setSaving(false);
    setOpen(false);
    toast.success("Scaleora OS configured for your business");
    onCompleted?.();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleDismiss() : setOpen(true))}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="size-5 text-primary" />
            Set up your Scaleora OS workspace
          </DialogTitle>
          <DialogDescription>
            Choose your business type so we can configure lead stages, custom fields, and your default pipeline automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleComplete} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ob-name" className="flex items-center gap-1.5">
                <Building2 className="size-3.5 text-muted-foreground" />
                Business Name
              </Label>
              <Input
                id="ob-name"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Studio Aura Interiors"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ob-currency">Currency</Label>
              <select
                id="ob-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.label} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Select Industry Template</Label>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {INDUSTRY_IDS.map((id) => {
                const tpl = INDUSTRY_TEMPLATES[id];
                const active = industry === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handlePickIndustry(id)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border p-3 text-left transition-all",
                      active
                        ? "border-primary bg-primary-soft ring-1 ring-primary/40"
                        : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-foreground">
                        {tpl.name}
                      </span>
                      {active && <Check className="size-3.5 text-primary" />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                      {tpl.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={handleDismiss}>
              Configure later
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
              Launch Workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
