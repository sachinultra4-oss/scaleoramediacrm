import { describe, expect, it } from "vitest";
import {
  computeInvoiceTotals,
  formatInvoiceNumber,
  resolveInvoiceStatus,
} from "./invoices";

describe("computeInvoiceTotals", () => {
  it("calculates subtotal, discount, GST/tax, total, and balance due", () => {
    const totals = computeInvoiceTotals({
      items: [
        { description: "Full Home Interior", quantity: 1, unit_price: 500000 },
        { description: "3D Visualization", quantity: 2, unit_price: 25000 },
      ],
      discountAmount: 50000,
      taxRate: 18,
      amountPaid: 200000,
    });

    expect(totals.subtotal).toBe(550000);
    expect(totals.discountAmount).toBe(50000);
    expect(totals.taxableAmount).toBe(500000);
    expect(totals.taxAmount).toBe(90000);
    expect(totals.totalAmount).toBe(590000);
    expect(totals.balanceDue).toBe(390000);
  });

  it("clamps discount so taxable amount never goes negative", () => {
    const totals = computeInvoiceTotals({
      items: [{ description: "Consultation", quantity: 1, unit_price: 1000 }],
      discountAmount: 5000,
      taxRate: 18,
      amountPaid: 0,
    });
    expect(totals.discountAmount).toBe(1000);
    expect(totals.totalAmount).toBe(0);
    expect(totals.balanceDue).toBe(0);
  });
});

describe("resolveInvoiceStatus", () => {
  it("marks invoice partial or paid based on recorded payments", () => {
    expect(
      resolveInvoiceStatus({
        currentStatus: "sent",
        totalAmount: 10000,
        amountPaid: 4000,
      }),
    ).toBe("partial");

    expect(
      resolveInvoiceStatus({
        currentStatus: "partial",
        totalAmount: 10000,
        amountPaid: 10000,
      }),
    ).toBe("paid");
  });

  it("marks unpaid sent invoices overdue past due date", () => {
    expect(
      resolveInvoiceStatus({
        currentStatus: "sent",
        totalAmount: 10000,
        amountPaid: 0,
        dueDate: "2026-12-01",
        now: new Date("2026-12-20T00:00:00Z"),
      }),
    ).toBe("overdue");
  });

  it("formats invoice numbers cleanly", () => {
    expect(formatInvoiceNumber("INV-", 1001)).toBe("INV-1001");
    expect(formatInvoiceNumber("SC-", 42)).toBe("SC-42");
  });
});
