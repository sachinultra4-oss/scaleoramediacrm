import { describe, expect, it } from "vitest";
import { computeBusinessReport, defaultRangeForPeriod } from "./reports";
import type { Contact } from "@/types";

function makeContact(overrides: Partial<Contact>): Contact {
  return {
    id: "c-1",
    user_id: "u-1",
    account_id: "a-1",
    phone: "+15550000001",
    created_at: "2026-12-18T10:00:00.000Z",
    updated_at: "2026-12-18T10:00:00.000Z",
    ...overrides,
  };
}

describe("computeBusinessReport", () => {
  it("computes date-range metrics, top services, sources, and location breakdown", () => {
    const contacts = [
      makeContact({
        id: "c-1",
        lead_status: "Converted",
        interested_service: "Full Home Interior",
        lead_source: "Instagram",
        location: "Mumbai",
        estimated_value: 500000,
        amount_paid: 200000,
        enquiry_date: "2026-12-18T09:00:00.000Z",
      }),
      makeContact({
        id: "c-2",
        lead_status: "Lost",
        interested_service: "Modular Kitchen",
        lead_source: "WhatsApp",
        location: "Pune",
        estimated_value: 150000,
        amount_paid: 0,
        enquiry_date: "2026-12-19T09:00:00.000Z",
      }),
      makeContact({
        id: "c-3",
        lead_status: "New",
        interested_service: "Consultation",
        location: "Mumbai",
        enquiry_date: "2026-11-01T09:00:00.000Z", // outside range
      }),
    ];

    const report = computeBusinessReport({
      contacts,
      invoices: [],
      appointments: [],
      activities: [],
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
    });

    expect(report.enquiriesReceived).toBe(2);
    expect(report.dealsConverted).toBe(1);
    expect(report.lostLeads).toBe(1);
    expect(report.revenueCollected).toBe(200000);
    expect(report.pendingPayments).toBe(300000);
    expect(report.conversionRate).toBe(0.5);
    expect(report.topServices[0].name).toBe("Full Home Interior");
    expect(report.locationBreakdown).toHaveLength(2);
  });

  it("filters accurately by branch/location", () => {
    const contacts = [
      makeContact({ id: "c-1", location: "Mumbai", amount_paid: 1000 }),
      makeContact({ id: "c-2", location: "Delhi", amount_paid: 2000 }),
    ];
    const report = computeBusinessReport({
      contacts,
      invoices: [],
      appointments: [],
      activities: [],
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      locationFilter: "Mumbai",
    });
    expect(report.enquiriesReceived).toBe(1);
    expect(report.revenueCollected).toBe(1000);
  });

  it("generates daily, weekly, and monthly default date ranges", () => {
    const ref = new Date("2026-12-20T12:00:00.000Z");
    expect(defaultRangeForPeriod("daily", ref)).toEqual({
      from: "2026-12-20",
      to: "2026-12-20",
    });
    expect(defaultRangeForPeriod("monthly", ref)).toEqual({
      from: "2026-12-01",
      to: "2026-12-20",
    });
  });
});
