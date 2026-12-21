"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Briefcase,
  Loader2,
  Package,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCan } from "@/hooks/use-can";
import { formatCurrency } from "@/lib/currency";
import { getIndustryTemplate } from "@/lib/scaleora/industries";
import type { ServiceProduct } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ServicesPage() {
  const supabase = createClient();
  const { account, accountId, defaultCurrency } = useAuth();
  const canEdit = useCan("send-messages");
  const industry = getIndustryTemplate(account?.industry);

  const [items, setItems] = useState<ServiceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<"service" | "product">("service");
  const [category, setCategory] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [taxRate, setTaxRate] = useState("0");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadItems = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    const { data } = await supabase
      .from("services_products")
      .select("*")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false });
    setItems((data ?? []) as ServiceProduct[]);
    setLoading(false);
  }, [accountId, supabase]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !name.trim()) return;
    setSaving(true);
    const { error } = await supabase.from("services_products").insert({
      account_id: accountId,
      name: name.trim(),
      item_type: itemType,
      category: category.trim() || null,
      unit_price: Math.max(0, Number(unitPrice) || 0),
      tax_rate: Math.max(0, Number(taxRate) || 0),
      description: description.trim() || null,
      is_active: true,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Offering added");
    setName("");
    setCategory("");
    setUnitPrice("");
    setTaxRate("0");
    setDescription("");
    setDialogOpen(false);
    loadItems();
  };

  const handleSeedIndustry = async () => {
    if (!accountId) return;
    setSeeding(true);
    const existing = new Set(items.map((i) => i.name.toLowerCase()));
    const toInsert = industry.sampleOfferings
      .filter((n) => !existing.has(n.toLowerCase()))
      .map((n) => ({
        account_id: accountId,
        name: n,
        item_type: "service" as const,
        category: industry.name,
        unit_price: 0,
        tax_rate: 0,
        is_active: true,
      }));
    if (toInsert.length > 0) {
      const { error } = await supabase.from("services_products").insert(toInsert);
      if (error) {
        toast.error(error.message);
        setSeeding(false);
        return;
      }
      toast.success(`Added ${toInsert.length} ${industry.name} offerings`);
      loadItems();
    } else {
      toast.info("Industry offerings are already in your catalog");
    }
    setSeeding(false);
  };

  const toggleActive = async (item: ServiceProduct) => {
    const { error } = await supabase
      .from("services_products")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    loadItems();
  };

  const removeItem = async (id: string) => {
    const { error } = await supabase
      .from("services_products")
      .delete()
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Offering removed");
    loadItems();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Services & Products
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage your pricing catalog for instant invoicing, quotations, and lead tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={handleSeedIndustry}
            disabled={!canEdit || seeding}
          >
            {seeding ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 size-4 text-primary" />
            )}
            Load {industry.name} Offerings
          </Button>
          <Button onClick={() => setDialogOpen(true)} disabled={!canEdit}>
            <Plus className="mr-1.5 size-4" />
            Add Offering
          </Button>
        </div>
      </div>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="size-4 text-primary" />
            Catalog ({items.length})
          </CardTitle>
          <CardDescription>
            Active services and products available in your invoice builder
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No services or products yet. Add your offerings or load your industry template above.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-card-2 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          {item.item_type === "product" ? (
                            <Package className="size-4" />
                          ) : (
                            <Briefcase className="size-4" />
                          )}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.category || item.item_type}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={item.is_active ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {item.is_active ? "Active" : "Paused"}
                      </Badge>
                    </div>
                    {item.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                    <div>
                      <p className="text-base font-bold tabular-nums text-foreground">
                        {formatCurrency(Number(item.unit_price), defaultCurrency)}
                      </p>
                      {Number(item.tax_rate) > 0 && (
                        <p className="text-[10px] text-muted-foreground">
                          +{item.tax_rate}% tax
                        </p>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleActive(item)}
                          className="h-7 px-2 text-xs"
                        >
                          {item.is_active ? "Pause" : "Activate"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeItem(item.id)}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Service or Product</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="sp-name">Name</Label>
              <Input
                id="sp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Full Home Interior / Dental Implant"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sp-type">Type</Label>
                <select
                  id="sp-type"
                  value={itemType}
                  onChange={(e) =>
                    setItemType(e.target.value as "service" | "product")
                  }
                  className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground"
                >
                  <option value="service">Service</option>
                  <option value="product">Product</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sp-cat">Category</Label>
                <Input
                  id="sp-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Consultation"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sp-price">Unit Price ({defaultCurrency})</Label>
                <Input
                  id="sp-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sp-tax">Tax / GST (%)</Label>
                <Input
                  id="sp-tax"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sp-desc">Description</Label>
              <Textarea
                id="sp-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save Offering
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
