export type SubscriptionPlanId = "starter" | "growth" | "enterprise";
export type SubscriptionStatus = "trial" | "active" | "suspended";

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  monthlyPriceUsd: number;
  monthlyPriceInr: number;
  maxTeamSeats: number;
  maxLocations: number;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlan> = {
  starter: {
    id: "starter",
    name: "Starter",
    monthlyPriceUsd: 29,
    monthlyPriceInr: 1999,
    maxTeamSeats: 3,
    maxLocations: 1,
    features: [
      "Overview Command Centre",
      "Leads & Customers CRM",
      "WhatsApp Inbox",
      "Appointments & Follow-ups",
    ],
  },
  growth: {
    id: "growth",
    name: "Growth",
    monthlyPriceUsd: 79,
    monthlyPriceInr: 4999,
    maxTeamSeats: 15,
    maxLocations: 5,
    features: [
      "Everything in Starter",
      "Invoices, GST & Payment Receipts",
      "Services & Products Catalog",
      "Daily / Weekly / Monthly Reports",
    ],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    monthlyPriceUsd: 199,
    monthlyPriceInr: 12999,
    maxTeamSeats: 100,
    maxLocations: 50,
    features: [
      "Everything in Growth",
      "Unlimited Multi-Location Branches",
      "Custom Team Roles & Audit Logs",
      "Priority Scaleora Media Support",
    ],
  },
};

/**
 * Checks whether an email address is listed in `SCALEORA_SUPER_ADMIN_EMAILS`.
 */
export function isSuperAdminEmail(
  email?: string | null,
  envValue = process.env.SCALEORA_SUPER_ADMIN_EMAILS,
): boolean {
  if (!email || !envValue) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const allowed = envValue
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(normalized);
}
