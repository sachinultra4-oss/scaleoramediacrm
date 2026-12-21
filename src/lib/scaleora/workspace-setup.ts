import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getIndustryTemplate,
  type IndustryId,
} from "./industries";

export interface ApplyWorkspaceSetupInput {
  accountId: string;
  userId: string;
  businessName: string;
  industry: IndustryId;
  defaultCurrency?: string;
  timezone?: string;
  businessDescription?: string;
  seedIndustryDefaults?: boolean;
}

/**
 * Persists business setup + industry template configuration onto the
 * caller's account and optionally seeds missing custom fields and an
 * initial pipeline from the chosen industry template.
 */
export async function applyWorkspaceSetup(
  supabase: SupabaseClient,
  input: ApplyWorkspaceSetupInput,
): Promise<{ error?: string }> {
  const tpl = getIndustryTemplate(input.industry);
  const currency = input.defaultCurrency || tpl.defaultCurrency;

  const { error: accountError } = await supabase
    .from("accounts")
    .update({
      name: input.businessName.trim(),
      industry: tpl.id,
      default_currency: currency,
      timezone: input.timezone || "UTC",
      business_description: input.businessDescription?.trim() || null,
      lead_statuses: tpl.leadStatuses,
      onboarding_completed: true,
    })
    .eq("id", input.accountId);

  if (accountError) {
    return { error: accountError.message };
  }

  if (input.seedIndustryDefaults) {
    const { data: existingFields } = await supabase
      .from("custom_fields")
      .select("field_name")
      .eq("account_id", input.accountId);

    const existingNames = new Set(
      (existingFields ?? []).map((f: { field_name: string }) =>
        f.field_name.toLowerCase(),
      ),
    );

    const newFields = tpl.customFields
      .filter((f) => !existingNames.has(f.field_name.toLowerCase()))
      .map((f) => ({
        user_id: input.userId,
        account_id: input.accountId,
        field_name: f.field_name,
        field_type: f.field_type,
        field_options: f.field_options ?? null,
      }));

    if (newFields.length > 0) {
      await supabase.from("custom_fields").insert(newFields);
    }

    const { data: existingPipelines } = await supabase
      .from("pipelines")
      .select("id")
      .eq("account_id", input.accountId)
      .limit(1);

    if (!existingPipelines || existingPipelines.length === 0) {
      const { data: pipeline } = await supabase
        .from("pipelines")
        .insert({
          user_id: input.userId,
          account_id: input.accountId,
          name: tpl.pipelineName,
          is_default: true,
        })
        .select("id")
        .single();

      if (pipeline?.id) {
        await supabase.from("pipeline_stages").insert(
          tpl.pipelineStages.map((s, idx) => ({
            pipeline_id: pipeline.id,
            name: s.name,
            color: s.color,
            position: idx,
          })),
        );
      }
    }
  }

  await supabase.from("business_activities").insert({
    account_id: input.accountId,
    actor_user_id: input.userId,
    event_type: "workspace_configured",
    title: `Workspace configured for ${tpl.name}`,
    description: `${input.businessName.trim()} (${currency})`,
  });

  return {};
}

export async function logBusinessActivity(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    actorUserId?: string | null;
    contactId?: string | null;
    eventType: string;
    title: string;
    description?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await supabase.from("business_activities").insert({
    account_id: params.accountId,
    actor_user_id: params.actorUserId ?? null,
    contact_id: params.contactId ?? null,
    event_type: params.eventType,
    title: params.title,
    description: params.description ?? null,
    metadata: params.metadata ?? {},
  });
}
