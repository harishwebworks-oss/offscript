import { z } from "zod";
import { WORKFLOW_STATES } from "@/lib/workflow/machine";
import type { RegistryModel } from "@/lib/models/router";

/** Runtime validation for rows read from Supabase. Untyped JSON never flows into logic unchecked. */

export const runRow = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  conversation_id: z.uuid(),
  owner_id: z.uuid(),
  state: z.enum(WORKFLOW_STATES),
  resume_state: z.enum(WORKFLOW_STATES).nullable(),
  version: z.number().int(),
  interview_round: z.number().int(),
  requirement_version: z.number().int(),
  status_reason: z.string().nullable(),
  context: z.record(z.string(), z.unknown()),
  lease_until: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type RunRow = z.infer<typeof runRow>;

export const stepRow = z.object({
  id: z.uuid(),
  run_id: z.uuid(),
  state: z.string(),
  status: z.enum(["running", "completed", "failed", "skipped", "invalidated"]),
  idempotency_key: z.string(),
  requirement_version: z.number().int(),
  output: z.record(z.string(), z.unknown()),
  model_id: z.string().nullable(),
  routing: z.record(z.string(), z.unknown()),
  error: z.string().nullable(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
});
export type StepRow = z.infer<typeof stepRow>;

export const requirementRow = z.object({
  id: z.uuid(),
  ref: z.string(),
  version: z.number().int(),
  section: z.string(),
  statement: z.string(),
  classification: z.enum(["mandatory", "recommended", "optional", "assumed", "unresolved"]),
  source: z.enum(["user_stated", "user_answer", "inferred", "delegated"]),
  status: z.enum(["active", "superseded"]),
});
export type RequirementRow = z.infer<typeof requirementRow>;

export const decisionRow = z.object({
  id: z.uuid(),
  run_id: z.uuid(),
  kind: z.string(),
  title: z.string(),
  proposal: z.string(),
  reason: z.string(),
  alternatives: z.array(z.string()),
  advantages: z.array(z.string()),
  disadvantages: z.array(z.string()),
  cost_implication: z.string(),
  recommendation: z.string(),
  status: z.enum(["pending", "approved", "rejected", "superseded"]),
  workflow_version: z.number().int(),
  requirement_version: z.number().int(),
  created_at: z.string(),
  resolved_at: z.string().nullable(),
});
export type DecisionRow = z.infer<typeof decisionRow>;

export const messageRow = z.object({
  id: z.uuid(),
  role: z.enum(["user", "assistant", "event"]),
  kind: z.string(),
  content: z.string(),
  payload: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});
export type MessageRow = z.infer<typeof messageRow>;

export const registryRow = z.object({
  model_id: z.string(),
  provider: z.string(),
  display_name: z.string(),
  capabilities: z.array(z.string()),
  context_window: z.number(),
  max_output_tokens: z.number(),
  price_input_per_mtok: z.coerce.number(),
  price_output_per_mtok: z.coerce.number(),
  free_tier_status: z.enum(["unverified", "eligible", "ineligible"]),
  available: z.boolean(),
  enabled: z.boolean(),
  data_policy_accepted: z.boolean(),
  rate_limited_until: z.string().nullable(),
});

export function toRegistryModel(r: z.infer<typeof registryRow>): RegistryModel {
  return {
    modelId: r.model_id,
    provider: r.provider,
    displayName: r.display_name,
    capabilities: r.capabilities,
    contextWindow: r.context_window,
    maxOutputTokens: r.max_output_tokens,
    priceInputPerMTok: r.price_input_per_mtok,
    priceOutputPerMTok: r.price_output_per_mtok,
    freeTierStatus: r.free_tier_status,
    available: r.available,
    enabled: r.enabled,
    dataPolicyAccepted: r.data_policy_accepted,
    rateLimitedUntil: r.rate_limited_until,
  };
}

export const budgetRow = z.object({
  workspace_id: z.uuid(),
  monthly_limit_usd: z.coerce.number(),
  free_allowance_usd: z.coerce.number(),
  per_user_monthly_limit_usd: z.coerce.number().nullable(),
  allow_paid: z.boolean(),
  finalization_reserve_usd: z.coerce.number(),
  max_interview_rounds: z.number().int(),
  max_refinement_rounds: z.number().int(),
});
export type BudgetRow = z.infer<typeof budgetRow>;
