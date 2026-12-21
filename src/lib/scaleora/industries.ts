export const INDUSTRY_IDS = [
  "general",
  "clinic",
  "interior_design",
  "real_estate",
  "jewellery",
  "marketing_agency",
] as const;

export type IndustryId = (typeof INDUSTRY_IDS)[number];

export const DEFAULT_LEAD_STATUSES = [
  "New",
  "Contacted",
  "Interested",
  "Meeting Scheduled",
  "Proposal Sent",
  "Converted",
  "Lost",
] as const;

export const DEFAULT_DASHBOARD_WIDGETS = [
  "kpis",
  "health",
  "revenue_chart",
  "activity",
  "followups",
  "pipeline",
  "team",
] as const;

export type DashboardWidgetId = (typeof DEFAULT_DASHBOARD_WIDGETS)[number];

export interface IndustryFieldTemplate {
  field_name: string;
  field_type: "text" | "number" | "date" | "select";
  field_options?: string[];
}

export interface IndustryStageTemplate {
  name: string;
  color: string;
}

export interface IndustryTemplate {
  id: IndustryId;
  name: string;
  tagline: string;
  customerLabel: string;
  pipelineName: string;
  defaultCurrency: string;
  leadStatuses: string[];
  pipelineStages: IndustryStageTemplate[];
  customFields: IndustryFieldTemplate[];
  sampleOfferings: string[];
}

export const INDUSTRY_TEMPLATES: Record<IndustryId, IndustryTemplate> = {
  general: {
    id: "general",
    name: "General Business",
    tagline: "Universal workspace for leads, customers, appointments, and revenue.",
    customerLabel: "Customers",
    pipelineName: "Sales Pipeline",
    defaultCurrency: "USD",
    leadStatuses: [...DEFAULT_LEAD_STATUSES],
    pipelineStages: [
      { name: "New Enquiry", color: "#6366f1" },
      { name: "Qualified", color: "#0ea5e9" },
      { name: "Proposal Sent", color: "#f59e0b" },
      { name: "Negotiation", color: "#ec4899" },
      { name: "Converted", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Preferred Contact Time", field_type: "text" },
      { field_name: "Budget Tier", field_type: "select", field_options: ["Standard", "Premium", "Enterprise"] },
    ],
    sampleOfferings: ["Core Service", "Premium Package", "Consultation"],
  },
  clinic: {
    id: "clinic",
    name: "Dental & Medical Clinic",
    tagline: "Manage patient enquiries, consultations, treatments, and follow-up visits.",
    customerLabel: "Patients",
    pipelineName: "Patient Care Pipeline",
    defaultCurrency: "INR",
    leadStatuses: [
      "New Enquiry",
      "Contacted",
      "Consultation Booked",
      "Treatment Plan Shared",
      "Under Treatment",
      "Completed",
      "Lost",
    ],
    pipelineStages: [
      { name: "Enquiry", color: "#06b6d4" },
      { name: "Consultation Booked", color: "#6366f1" },
      { name: "Treatment Plan", color: "#f59e0b" },
      { name: "Active Care", color: "#8b5cf6" },
      { name: "Completed", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Treatment Type", field_type: "select", field_options: ["Consultation", "Cleaning", "Aligners / Ortho", "Implant", "Cosmetic"] },
      { field_name: "Preferred Doctor", field_type: "text" },
      { field_name: "Patient Age", field_type: "number" },
    ],
    sampleOfferings: ["Initial Consultation", "Dental Cleaning", "Clear Aligners", "Root Canal"],
  },
  interior_design: {
    id: "interior_design",
    name: "Interior Design Studio",
    tagline: "Track consultations, site visits, 3D design approvals, quotations, and instalments.",
    customerLabel: "Clients",
    pipelineName: "Project Execution Pipeline",
    defaultCurrency: "INR",
    leadStatuses: [
      "New",
      "Discovery Call",
      "Site Visit Done",
      "Concept & 3D",
      "Quotation Sent",
      "Advance Paid",
      "Lost",
    ],
    pipelineStages: [
      { name: "Consultation", color: "#8b5cf6" },
      { name: "Site Measurement", color: "#06b6d4" },
      { name: "Design & Quote", color: "#f59e0b" },
      { name: "Execution", color: "#ec4899" },
      { name: "Handover", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Property Configuration", field_type: "select", field_options: ["2 BHK", "3 BHK", "Villa", "Commercial Office", "Retail"] },
      { field_name: "Area (sq.ft)", field_type: "number" },
      { field_name: "Target Handover Date", field_type: "date" },
    ],
    sampleOfferings: ["Full Home Interiors", "Modular Kitchen", "Commercial Fit-out", "Design Consultation"],
  },
  real_estate: {
    id: "real_estate",
    name: "Real Estate & Brokerage",
    tagline: "Organize property enquiries, site visits, negotiations, and bookings.",
    customerLabel: "Buyers & Investors",
    pipelineName: "Property Sales Pipeline",
    defaultCurrency: "AED",
    leadStatuses: [
      "New",
      "Contacted",
      "Requirement Qualified",
      "Site Visit Scheduled",
      "Offer / Negotiation",
      "Booked",
      "Lost",
    ],
    pipelineStages: [
      { name: "Property Enquiry", color: "#0ea5e9" },
      { name: "Site Visit", color: "#6366f1" },
      { name: "Shortlisted", color: "#f59e0b" },
      { name: "Booking Advance", color: "#ec4899" },
      { name: "Closed / Registered", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Property Type", field_type: "select", field_options: ["Apartment", "Villa", "Plot", "Commercial"] },
      { field_name: "Preferred Location", field_type: "text" },
      { field_name: "Purchase Timeline", field_type: "select", field_options: ["Immediate", "1-3 Months", "3-6 Months", "Exploring"] },
    ],
    sampleOfferings: ["Luxury Apartment", "Commercial Space", "Villa Plot", "Investment Unit"],
  },
  jewellery: {
    id: "jewellery",
    name: "Jewellery & Luxury Retail",
    tagline: "Track bespoke orders, showroom appointments, custom designs, and payments.",
    customerLabel: "Clients",
    pipelineName: "Bespoke Order Pipeline",
    defaultCurrency: "INR",
    leadStatuses: [
      "New",
      "Contacted",
      "Showroom Visit",
      "Design Shortlisted",
      "Order Confirmed",
      "Delivered",
      "Lost",
    ],
    pipelineStages: [
      { name: "Enquiry", color: "#f59e0b" },
      { name: "Showroom Visit", color: "#8b5cf6" },
      { name: "Custom Sketch", color: "#06b6d4" },
      { name: "Crafting", color: "#ec4899" },
      { name: "Delivered", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Category", field_type: "select", field_options: ["Bridal", "Diamond Ring", "Necklace Set", "Bangles", "Custom Order"] },
      { field_name: "Metal Preference", field_type: "select", field_options: ["22K Gold", "18K Gold", "Rose Gold", "Platinum"] },
      { field_name: "Occasion Date", field_type: "date" },
    ],
    sampleOfferings: ["Bridal Collection", "Solitaire Ring", "Custom Polki Set", "Gold Bullion"],
  },
  marketing_agency: {
    id: "marketing_agency",
    name: "Marketing & Creative Agency",
    tagline: "Manage inbound client leads, discovery calls, proposals, and retainers.",
    customerLabel: "Clients",
    pipelineName: "Agency Client Pipeline",
    defaultCurrency: "USD",
    leadStatuses: [
      "New",
      "Contacted",
      "Discovery Call",
      "Audit Ready",
      "Proposal Sent",
      "Retainer Signed",
      "Lost",
    ],
    pipelineStages: [
      { name: "Inbound Lead", color: "#6366f1" },
      { name: "Discovery Call", color: "#0ea5e9" },
      { name: "Proposal Sent", color: "#f59e0b" },
      { name: "Contract Review", color: "#ec4899" },
      { name: "Active Retainer", color: "#10b981" },
    ],
    customFields: [
      { field_name: "Website URL", field_type: "text" },
      { field_name: "Primary Goal", field_type: "select", field_options: ["Lead Generation", "Performance Ads", "Branding & Web", "Social Media"] },
      { field_name: "Monthly Ad Spend", field_type: "number" },
    ],
    sampleOfferings: ["Performance Marketing", "Brand Identity", "Web Development", "Full Growth Retainer"],
  },
};

export function isIndustryId(value: unknown): value is IndustryId {
  return (
    typeof value === "string" &&
    (INDUSTRY_IDS as readonly string[]).includes(value)
  );
}

export function getIndustryTemplate(value: unknown): IndustryTemplate {
  return isIndustryId(value)
    ? INDUSTRY_TEMPLATES[value]
    : INDUSTRY_TEMPLATES.general;
}
