import type { InvoiceStatus } from "@/types";

export interface InvoiceLineDraft {
  service_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
  balanceDue: number;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Computes subtotal, discount, tax/GST, total, and balance due from
 * invoice line items, discount, tax rate %, and recorded payments.
 */
export function computeInvoiceTotals(params: {
  items: InvoiceLineDraft[];
  discountAmount?: number;
  taxRate?: number;
  amountPaid?: number;
}): InvoiceTotals {
  const subtotal = roundMoney(
    params.items.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const price = Math.max(0, Number(item.unit_price) || 0);
      return sum + qty * price;
    }, 0),
  );

  const rawDiscount = Math.max(0, Number(params.discountAmount) || 0);
  const discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
  const taxableAmount = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxRate = Math.max(0, Number(params.taxRate) || 0);
  const taxAmount = roundMoney((taxableAmount * taxRate) / 100);
  const totalAmount = roundMoney(taxableAmount + taxAmount);
  const paid = Math.max(0, Number(params.amountPaid) || 0);
  const balanceDue = roundMoney(Math.max(0, totalAmount - paid));

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    totalAmount,
    balanceDue,
  };
}

/**
 * Derives the next invoice status after a payment or due-date check.
 */
export function resolveInvoiceStatus(params: {
  currentStatus: InvoiceStatus;
  totalAmount: number;
  amountPaid: number;
  dueDate?: string | null;
  now?: Date;
}): InvoiceStatus {
  if (params.currentStatus === "cancelled") return "cancelled";
  const total = roundMoney(params.totalAmount);
  const paid = roundMoney(params.amountPaid);

  if (total > 0 && paid >= total) return "paid";
  if (paid > 0 && paid < total) return "partial";

  if (
    params.dueDate &&
    params.currentStatus !== "draft" &&
    new Date(params.dueDate).getTime() < (params.now ?? new Date()).getTime()
  ) {
    return "overdue";
  }

  return params.currentStatus;
}

export function formatInvoiceNumber(prefix: string, seq: number): string {
  const cleanPrefix = (prefix || "INV-").trim();
  return `${cleanPrefix}${seq}`;
}
