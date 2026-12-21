import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEAD_STATUSES,
  getIndustryTemplate,
  INDUSTRY_IDS,
  INDUSTRY_TEMPLATES,
  isIndustryId,
} from "./industries";

describe("Scaleora OS industry templates", () => {
  it("exposes templates for every supported industry id", () => {
    for (const id of INDUSTRY_IDS) {
      expect(isIndustryId(id)).toBe(true);
      const tpl = getIndustryTemplate(id);
      expect(tpl.id).toBe(id);
      expect(tpl.leadStatuses.length).toBeGreaterThanOrEqual(5);
      expect(tpl.pipelineStages.length).toBeGreaterThanOrEqual(4);
      expect(tpl.customFields.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("falls back safely to general for unknown industry strings", () => {
    expect(isIndustryId("unknown_vertical")).toBe(false);
    expect(getIndustryTemplate("unknown_vertical")).toEqual(
      INDUSTRY_TEMPLATES.general,
    );
    expect(getIndustryTemplate(null)).toEqual(INDUSTRY_TEMPLATES.general);
  });

  it("includes standard CRM lifecycle statuses by default", () => {
    expect(DEFAULT_LEAD_STATUSES).toEqual([
      "New",
      "Contacted",
      "Interested",
      "Meeting Scheduled",
      "Proposal Sent",
      "Converted",
      "Lost",
    ]);
  });
});
