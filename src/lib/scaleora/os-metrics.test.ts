import { describe, expect, it } from "vitest";
import { computeCommandMetrics } from "./os-metrics";
import type { Contact } from "@/types";

function makeContact(overrides: Partial<Contact>): Contact {
  return {
    id: "c-1",
    user_id: "u-1",
    account_id: "a-1",
    phone: "+15550000001",
    created_at: "2026-12-20T08:00:00.000Z",
    updated_at: "2026-12-20T08:00:00.000Z",
    ...overrides,
  };
}

describe("computeCommandMetrics", () => {
  it("returns zeroed real metrics when there are no business records", () => {
    const metrics = computeCommandMetrics({
      contacts: [],
      wonDealsValue: 0,
      wonDealsCount: 0,
      appointments: [],
      activities: [],
      medianReplyMinutes: null,
      now: new Date("2026-12-20T12:00:00.000Z"),
    });

    expect(metrics.enquiriesToday).toBe(0);
    expect(metrics.enquiriesThisMonth).toBe(0);
    expect(metrics.totalRevenue).toBe(0);
    expect(metrics.pendingPayments).toBe(0);
    expect(metrics.conversionRate).toBeNull();
    expect(metrics.healthScore.overall).toBe(0);
    expect(metrics.monthlySeries).toHaveLength(6);
  });

  it("derives revenue, pending payments, conversions, and follow-ups accurately from records", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const contacts = [
      makeContact({
        id: "c-1",
        lead_status: "Converted",
        estimated_value: 500000,
        amount_paid: 200000,
        enquiry_date: "2026-12-20T09:00:00.000Z",
        follow_up_at: "2026-12-21T10:00:00.000Z",
      }),
      makeContact({
        id: "c-2",
        lead_status: "Interested",
        estimated_value: 100000,
        amount_paid: 0,
        enquiry_date: "2026-12-10T09:00:00.000Z",
      }),
      makeContact({
        id: "c-3",
        lead_status: "Lost",
        estimated_value: 50000,
        amount_paid: 0,
        enquiry_date: "2026-11-15T09:00:00.000Z",
      }),
    ];

    const metrics = computeCommandMetrics({
      contacts,
      wonDealsValue: 0,
      wonDealsCount: 0,
      appointments: [
        {
          id: "apt-1",
          account_id: "a-1",
          contact_id: "c-1",
          assigned_user_id: null,
          title: "Design Consultation",
          scheduled_at: "2026-12-20T15:00:00.000Z",
          duration_minutes: 45,
          status: "scheduled",
          location: null,
          notes: null,
          created_at: "2026-12-19T10:00:00.000Z",
          updated_at: "2026-12-19T10:00:00.000Z",
        },
      ],
      activities: [],
      medianReplyMinutes: 4,
      now,
    });

    expect(metrics.enquiriesToday).toBe(1);
    expect(metrics.enquiriesThisMonth).toBe(2);
    expect(metrics.newCustomers).toBe(1);
    expect(metrics.activeCustomers).toBe(2);
    expect(metrics.totalRevenue).toBe(200000);
    // Lost contact's estimated value is excluded from pending payments
    expect(metrics.pendingPayments).toBe(400000);
    expect(metrics.conversionRate).toBeCloseTo(1 / 3);
    expect(metrics.upcomingAppointments).toBe(1);
    expect(metrics.followUpsDueCount).toBe(1);
  });
});
