"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CreditCard,
  FileText,
  Loader2,
  Plus,
  Printer,
  Receipt,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCan } from "@/hooks/use-can";
import { formatCurrency } from "@/lib/currency";
import {
  computeInvoiceTotals,
  formatInvoiceNumber,
  resolveInvoiceStatus,
  type InvoiceLineDraft,
} from "@/lib/scaleora/invoices";
import { logBusinessActivity } from "@/lib/scaleora/workspace-setup";
import type {
  Contact,
  Invoice,
  InvoiceItem,
  InvoicePayment,
  InvoiceStatus,
  ServiceProduct,
} from "@/types";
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

type InvoiceRow = Invoice & {
  contacts?: { name: string | null; phone: string; email: string | null; location?: string | null } | null;
};

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-500/15 text-blue-400",
  partial: "bg-amber-500/15 text-amber-400",
  paid: "bg-emerald-500/15 text-emerald-400",
  overdue: "bg-red-500/15 text-red-400",
  cancelled: "bg-muted text-muted-foreground line-through",
};

export default function InvoicesPage() {
  const supabase = createClient();
  const { user, account, accountId, defaultCurrency } = useAuth();
  const canEdit = useCan("send-messages");

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [contacts, setContacts] = useState<Pick<Contact, "id" | "name" | "phone">[]>([]);
  const [catalog, setCatalog] = useState<ServiceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | InvoiceStatus>("all");

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [contactId, setContactId] = useState("");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<InvoiceLineDraft[]>([
    { description: "", quantity: 1, unit_price: 0 },
  ]);
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Payment modal
  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("bank_transfer");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Printable PDF preview modal
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRow | null>(null);
  const [previewItems, setPreviewItems] = useState<InvoiceItem[]>([]);
  const [previewPayments, setPreviewPayments] = useState<InvoicePayment[]>([]);

  const loadData = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    const [invRes, contactRes, catRes] = await Promise.all([
      supabase
        .from("invoices")
        .select("*, contacts(name, phone, email, location)")
        .eq("account_id", accountId)
        .order("created_at", { ascending: false }),
      supabase
        .from("contacts")
        .select("id, name, phone")
        .eq("account_id", accountId)
        .order("name")
        .limit(200),
      supabase
        .from("services_products")
        .select("*")
        .eq("account_id", accountId)
        .eq("is_active", true)
        .order("name"),
    ]);

    const rows = (invRes.data ?? []) as InvoiceRow[];
    setInvoices(rows);
    setContacts((contactRes.data ?? []) as Pick<Contact, "id" | "name" | "phone">[]);
    setCatalog((catRes.data ?? []) as ServiceProduct[]);
    setInvoiceNumber(formatInvoiceNumber("INV-", 1001 + rows.length));
    setLoading(false);
  }, [accountId, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const draftTotals = computeInvoiceTotals({
    items: lines,
    discountAmount: Number(discountAmount) || 0,
    taxRate: Number(taxRate) || 0,
    amountPaid: 0,
  });

  const addLine = () => {
    setLines((prev) => [...prev, { description: "", quantity: 1, unit_price: 0 }]);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const pickCatalogItem = (idx: number, serviceId: string) => {
    const svc = catalog.find((c) => c.id === serviceId);
    if (!svc) return;
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              ...line,
              service_id: svc.id,
              description: svc.name,
              unit_price: Number(svc.unit_price),
            }
          : line,
      ),
    );
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !invoiceNumber.trim()) return;
    const validLines = lines.filter((l) => l.description.trim());
    if (validLines.length === 0) {
      toast.error("Add at least one line item");
      return;
    }

    setSavingInvoice(true);
    const { data: created, error } = await supabase
      .from("invoices")
      .insert({
        account_id: accountId,
        contact_id: contactId || null,
        created_by: user?.id ?? null,
        invoice_number: invoiceNumber.trim(),
        status: "sent",
        issue_date: issueDate,
        due_date: dueDate || null,
        currency: defaultCurrency,
        subtotal: draftTotals.subtotal,
        discount_amount: draftTotals.discountAmount,
        tax_rate: Number(taxRate) || 0,
        tax_amount: draftTotals.taxAmount,
        total_amount: draftTotals.totalAmount,
        amount_paid: 0,
        notes: notes.trim() || null,
      })
      .select("id")
      .single();

    if (error || !created) {
      toast.error(error?.message || "Failed to create invoice");
      setSavingInvoice(false);
      return;
    }

    await supabase.from("invoice_items").insert(
      validLines.map((l) => ({
        invoice_id: created.id,
        service_id: l.service_id ?? null,
        description: l.description.trim(),
        quantity: Math.max(0, Number(l.quantity) || 1),
        unit_price: Math.max(0, Number(l.unit_price) || 0),
        line_total:
          Math.max(0, Number(l.quantity) || 1) *
          Math.max(0, Number(l.unit_price) || 0),
      })),
    );

    await logBusinessActivity(supabase, {
      accountId,
      actorUserId: user?.id,
      contactId: contactId || null,
      eventType: "invoice_created",
      title: `Invoice ${invoiceNumber.trim()} created`,
      description: formatCurrency(draftTotals.totalAmount, defaultCurrency),
    });

    toast.success(`Invoice ${invoiceNumber.trim()} created`);
    setCreateOpen(false);
    setLines([{ description: "", quantity: 1, unit_price: 0 }]);
    setNotes("");
    setDiscountAmount("0");
    setSavingInvoice(false);
    loadData();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !payTarget) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }

    setSavingPayment(true);
    const { error: payErr } = await supabase.from("invoice_payments").insert({
      account_id: accountId,
      invoice_id: payTarget.id,
      recorded_by: user?.id ?? null,
      amount: amt,
      payment_method: payMethod,
      reference_number: payRef.trim() || null,
      notes: payNotes.trim() || null,
    });

    if (payErr) {
      toast.error(payErr.message);
      setSavingPayment(false);
      return;
    }

    const newPaid = Number(payTarget.amount_paid || 0) + amt;
    const nextStatus = resolveInvoiceStatus({
      currentStatus: payTarget.status,
      totalAmount: Number(payTarget.total_amount),
      amountPaid: newPaid,
      dueDate: payTarget.due_date,
    });

    await supabase
      .from("invoices")
      .update({ amount_paid: newPaid, status: nextStatus })
      .eq("id", payTarget.id);

    if (payTarget.contact_id) {
      const { data: contactRow } = await supabase
        .from("contacts")
        .select("amount_paid")
        .eq("id", payTarget.contact_id)
        .single();
      const prevContactPaid = Number(contactRow?.amount_paid ?? 0) || 0;
      await supabase
        .from("contacts")
        .update({ amount_paid: prevContactPaid + amt })
        .eq("id", payTarget.contact_id);
    }

    await logBusinessActivity(supabase, {
      accountId,
      actorUserId: user?.id,
      contactId: payTarget.contact_id,
      eventType: "payment_received",
      title: `Payment received for ${payTarget.invoice_number}`,
      description: `${formatCurrency(amt, payTarget.currency)} via ${payMethod}`,
    });

    toast.success("Payment recorded");
    setPayTarget(null);
    setPayAmount("");
    setPayRef("");
    setPayNotes("");
    setSavingPayment(false);
    loadData();
  };

  const openPreview = async (inv: InvoiceRow) => {
    setPreviewInvoice(inv);
    const [itemsRes, paysRes] = await Promise.all([
      supabase.from("invoice_items").select("*").eq("invoice_id", inv.id),
      supabase
        .from("invoice_payments")
        .select("*")
        .eq("invoice_id", inv.id)
        .order("paid_at", { ascending: false }),
    ]);
    setPreviewItems((itemsRes.data ?? []) as InvoiceItem[]);
    setPreviewPayments((paysRes.data ?? []) as InvoicePayment[]);
  };

  const totalInvoiced = invoices
    .filter((i) => i.status !== "cancelled")
    .reduce((s, i) => s + Number(i.total_amount || 0), 0);
  const totalCollected = invoices
    .filter((i) => i.status !== "cancelled")
    .reduce((s, i) => s + Number(i.amount_paid || 0), 0);
  const totalPending = Math.max(0, totalInvoiced - totalCollected);

  const visible = invoices.filter((i) =>
    statusFilter === "all" ? true : i.status === statusFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Invoices & Payments
          </h2>
          <p className="text-sm text-muted-foreground">
            Generate branded invoices, collect advances & instalments, and print PDF receipts.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} disabled={!canEdit}>
          <Plus className="mr-1.5 size-4" />
          New Invoice
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Billed</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(totalInvoiced, defaultCurrency)}
            </p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Collected</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
              {formatCurrency(totalCollected, defaultCurrency)}
            </p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Outstanding / Pending</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-400">
              {formatCurrency(totalPending, defaultCurrency)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "sent", "partial", "paid", "overdue", "draft"] as const).map((st) => (
          <Button
            key={st}
            size="sm"
            variant={statusFilter === st ? "default" : "outline"}
            onClick={() => setStatusFilter(st)}
            className="capitalize"
          >
            {st}
          </Button>
        ))}
      </div>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="size-4 text-primary" />
            Invoices ({visible.length})
          </CardTitle>
          <CardDescription>
            Click Receipt / PDF to preview or record an advance/instalment payment
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No invoices found.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {visible.map((inv) => {
                const due = Math.max(
                  0,
                  Number(inv.total_amount) - Number(inv.amount_paid),
                );
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-foreground">
                          {inv.invoice_number}
                        </span>
                        <Badge className={STATUS_BADGE[inv.status]}>
                          {inv.status}
                        </Badge>
                        {inv.contacts && (
                          <span className="text-sm text-foreground">
                            · {inv.contacts.name || inv.contacts.phone}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Issued {inv.issue_date}
                        {inv.due_date ? ` · Due ${inv.due_date}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-right tabular-nums">
                        <p className="text-sm font-bold text-foreground">
                          {formatCurrency(Number(inv.total_amount), inv.currency)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Paid {formatCurrency(Number(inv.amount_paid), inv.currency)}
                          {due > 0 ? ` · Due ${formatCurrency(due, inv.currency)}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canEdit && due > 0 && inv.status !== "cancelled" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPayTarget(inv);
                              setPayAmount(String(due));
                            }}
                          >
                            <CreditCard className="mr-1 size-3.5 text-emerald-400" />
                            Record Payment
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openPreview(inv)}
                        >
                          <Receipt className="mr-1 size-3.5" />
                          PDF / Receipt
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Invoice Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Invoice</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Invoice #</Label>
                <Input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Issue Date</Label>
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Customer</Label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground"
              >
                <option value="">— Select customer —</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.phone} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Line Items</Label>
                <Button type="button" size="sm" variant="outline" onClick={addLine}>
                  <Plus className="mr-1 size-3.5" />
                  Add Item
                </Button>
              </div>
              {lines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-border bg-muted/30 p-2"
                >
                  {catalog.length > 0 && (
                    <div className="col-span-12 sm:col-span-4">
                      <select
                        value={line.service_id ?? ""}
                        onChange={(e) => pickCatalogItem(idx, e.target.value)}
                        className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
                      >
                        <option value="">Custom item...</option>
                        {catalog.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({formatCurrency(Number(s.unit_price), defaultCurrency)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className={catalog.length > 0 ? "col-span-6 sm:col-span-4" : "col-span-7"}>
                    <Input
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, description: e.target.value } : l,
                          ),
                        )
                      }
                      placeholder="Description"
                      className="h-8 text-xs"
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quantity: Number(e.target.value) } : l,
                          ),
                        )
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className={catalog.length > 0 ? "col-span-3 sm:col-span-1" : "col-span-2"}>
                    <Input
                      type="number"
                      min={0}
                      value={line.unit_price}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unit_price: Number(e.target.value) } : l,
                          ),
                        )
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Discount ({defaultCurrency})</Label>
                <Input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>GST / Tax (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card-2 p-3 text-sm tabular-nums space-y-1">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatCurrency(draftTotals.subtotal, defaultCurrency)}</span>
              </div>
              {draftTotals.discountAmount > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span>-{formatCurrency(draftTotals.discountAmount, defaultCurrency)}</span>
                </div>
              )}
              {draftTotals.taxAmount > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax ({taxRate}%)</span>
                  <span>{formatCurrency(draftTotals.taxAmount, defaultCurrency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 font-bold text-foreground">
                <span>Total</span>
                <span>{formatCurrency(draftTotals.totalAmount, defaultCurrency)}</span>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Notes / Payment Terms</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Thank you for your business."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingInvoice}>
                {savingInvoice && <Loader2 className="mr-2 size-4 animate-spin" />}
                Create Invoice
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Payment Modal */}
      <Dialog open={!!payTarget} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment — {payTarget?.invoice_number}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Amount ({payTarget?.currency ?? defaultCurrency})</Label>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground"
              >
                <option value="bank_transfer">Bank Transfer / NEFT / RTGS</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Reference / Transaction ID</Label>
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Optional reference number"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="e.g. Booking advance / 1st instalment"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setPayTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPayment}>
                {savingPayment && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printable PDF Invoice & Receipt Modal */}
      <Dialog open={!!previewInvoice} onOpenChange={(o) => !o && setPreviewInvoice(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {previewInvoice && (
            <div className="space-y-5 p-2">
              <div className="flex items-start justify-between border-b border-border pb-4">
                <div>
                  <h3 className="text-xl font-bold text-foreground">
                    {account?.name || "Scaleora OS Business"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {account?.business_description || "Official Invoice & Payment Receipt"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-primary">
                    {previewInvoice.invoice_number}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Issued: {previewInvoice.issue_date}
                  </p>
                </div>
              </div>

              {previewInvoice.contacts && (
                <div className="text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">Bill To:</p>
                  <p>{previewInvoice.contacts.name || previewInvoice.contacts.phone}</p>
                  <p>{previewInvoice.contacts.phone}</p>
                  {previewInvoice.contacts.email && <p>{previewInvoice.contacts.email}</p>}
                </div>
              )}

              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-left">Item</th>
                      <th className="p-2.5 text-right">Qty</th>
                      <th className="p-2.5 text-right">Rate</th>
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {previewItems.map((it) => (
                      <tr key={it.id}>
                        <td className="p-2.5 text-foreground">{it.description}</td>
                        <td className="p-2.5 text-right tabular-nums">{it.quantity}</td>
                        <td className="p-2.5 text-right tabular-nums">
                          {formatCurrency(Number(it.unit_price), previewInvoice.currency)}
                        </td>
                        <td className="p-2.5 text-right font-medium tabular-nums">
                          {formatCurrency(Number(it.line_total), previewInvoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-xs space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-bold text-foreground">
                    {formatCurrency(Number(previewInvoice.total_amount), previewInvoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paid</span>
                  <span className="font-semibold text-emerald-400">
                    {formatCurrency(Number(previewInvoice.amount_paid), previewInvoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-1">
                  <span className="font-semibold text-foreground">Balance Due</span>
                  <span className="font-bold text-amber-400">
                    {formatCurrency(
                      Math.max(
                        0,
                        Number(previewInvoice.total_amount) - Number(previewInvoice.amount_paid),
                      ),
                      previewInvoice.currency,
                    )}
                  </span>
                </div>
              </div>

              {previewPayments.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-3">
                  <p className="text-xs font-semibold text-foreground">Payment Receipts</p>
                  {previewPayments.map((p) => (
                    <div key={p.id} className="flex justify-between text-xs text-muted-foreground">
                      <span>
                        {new Date(p.paid_at).toLocaleDateString()} · {p.payment_method}
                        {p.reference_number ? ` (${p.reference_number})` : ""}
                      </span>
                      <span className="font-medium text-foreground">
                        {formatCurrency(Number(p.amount), previewInvoice.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="mr-1.5 size-4" />
                  Print / Save PDF
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
