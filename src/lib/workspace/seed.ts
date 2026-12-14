import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CATALOG_VERIFIED_AT, SEED_CATALOG } from "@/lib/models/catalog";

/** Rows for a new workspace's model registry. Free-tier status always starts unverified. */
export function registrySeedRows(workspaceId: string) {
  return SEED_CATALOG.map((m) => ({
    workspace_id: workspaceId,
    provider: m.provider,
    model_id: m.modelId,
    display_name: m.displayName,
    capabilities: m.capabilities,
    context_window: m.contextWindow,
    max_output_tokens: m.maxOutputTokens,
    input_modalities: m.inputModalities,
    structured_output: m.capabilities.includes("structured-output"),
    tool_support: m.capabilities.includes("tool-use"),
    price_input_per_mtok: m.priceInputPerMTok,
    price_output_per_mtok: m.priceOutputPerMTok,
    free_tier_status: "unverified",
    enabled: true,
    // Confidential workspaces only route to models whose data terms the owner has accepted.
    data_policy_accepted: false,
    privacy_notes: "Routed through Vercel AI Gateway. Review the provider's data retention terms before accepting.",
    last_verified_at: CATALOG_VERIFIED_AT,
  }));
}

/** Creates a workspace with its owner, budget policy, model registry and credential metadata. */
export async function createWorkspace(admin: SupabaseClient, ownerId: string, name: string) {
  const { data: ws, error } = await admin.from("workspaces").insert({ name, owner_id: ownerId }).select("id").single();
  if (error) throw new Error(`Could not create workspace: ${error.message}`);
  const id = ws.id as string;
  const steps = [
    admin.from("workspace_members").insert({ workspace_id: id, user_id: ownerId, role: "owner" }),
    admin.from("budget_policies").insert({ workspace_id: id, updated_by: ownerId }),
    admin.from("model_registry").insert(registrySeedRows(id)),
    admin.from("provider_credentials_metadata").insert({
      workspace_id: id,
      provider: "vercel-ai-gateway",
      env_var_name: "AI_GATEWAY_API_KEY",
      created_by: ownerId,
    }),
    admin.from("audit_events").insert({ workspace_id: id, actor_id: ownerId, action: "workspace.created", target_type: "workspace", target_id: id }),
  ];
  for (const step of steps) {
    const { error: e } = await step;
    if (e) throw new Error(`Workspace setup failed: ${e.message}`);
  }
  return id;
}
