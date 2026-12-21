import { describe, expect, it } from "vitest";
import { isSuperAdminEmail, SUBSCRIPTION_PLANS } from "./super-admin";

describe("Scaleora Super Admin helpers", () => {
  it("validates comma-separated super admin emails case-insensitively", () => {
    const env = "founder@scaleoramedia.com, Ops@ScaleoraMedia.com ";
    expect(isSuperAdminEmail("founder@scaleoramedia.com", env)).toBe(true);
    expect(isSuperAdminEmail("ops@scaleoramedia.com", env)).toBe(true);
    expect(isSuperAdminEmail("client@business.com", env)).toBe(false);
    expect(isSuperAdminEmail(null, env)).toBe(false);
    expect(isSuperAdminEmail("founder@scaleoramedia.com", "")).toBe(false);
  });

  it("defines starter, growth, and enterprise plans", () => {
    expect(SUBSCRIPTION_PLANS.starter.maxTeamSeats).toBe(3);
    expect(SUBSCRIPTION_PLANS.growth.maxLocations).toBe(5);
    expect(SUBSCRIPTION_PLANS.enterprise.maxTeamSeats).toBe(100);
  });
});
