import type { Metadata } from "next";
import { SettingsView, type SettingsData } from "@/components/settings/settings-view";
import { aiGatewayConfigured } from "@/lib/env.server";
import { getDb, getViewer } from "@/lib/session.server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await getViewer();
  const db = await getDb();
  const ws = viewer.workspace!;
  const owner = ws.role === "owner";

  const [prefs, budget, usage, registry, members, memory, invitations, credentials] = await Promise.all([
    db.from("user_preferences").select("*").eq("user_id", viewer.userId).single(),
    db.from("budget_policies").select("*").eq("workspace_id", ws.id).single(),
    db.rpc("month_usage", { p_workspace: ws.id }),
    db.from("model_registry").select("model_id, provider, display_name, price_input_per_mtok, price_output_per_mtok, free_tier_status, available, enabled, data_policy_accepted, last_verified_at, context_window").eq("workspace_id", ws.id).order("provider"),
    db.from("workspace_members").select("user_id, role, joined_at").eq("workspace_id", ws.id).order("joined_at"),
    db.from("memory_entries").select("id, user_id, kind, content, shared_with_team, updated_at").eq("workspace_id", ws.id).order("updated_at", { ascending: false }),
    owner ? db.from("invitations").select("id, email, expires_at, accepted_at, revoked_at, created_at").eq("workspace_id", ws.id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    owner ? db.from("provider_credentials_metadata").select("provider, env_var_name, status, last_checked_at").eq("workspace_id", ws.id) : Promise.resolve({ data: [] }),
  ]);

  const memberIds = (members.data ?? []).map((m) => m.user_id as string);
  const { data: profiles } = await db.from("profiles").select("id, display_name").in("id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"]);
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]));
  const u = Array.isArray(usage.data) ? usage.data[0] : usage.data;

  const data: SettingsData = {
    viewer: { userId: viewer.userId, email: viewer.email, displayName: viewer.displayName, role: ws.role },
    workspace: { name: ws.name, confidential: ws.confidential },
    preferences: {
      memory_enabled: prefs.data?.memory_enabled ?? true,
      communication_language: prefs.data?.communication_language ?? "auto",
      prompt_language: prefs.data?.prompt_language ?? "en",
      share_memory_with_team: prefs.data?.share_memory_with_team ?? false,
    },
    budget: {
      monthly_limit_usd: Number(budget.data?.monthly_limit_usd ?? 5),
      free_allowance_usd: Number(budget.data?.free_allowance_usd ?? 5),
      per_user_monthly_limit_usd: budget.data?.per_user_monthly_limit_usd === null || budget.data?.per_user_monthly_limit_usd === undefined ? null : Number(budget.data.per_user_monthly_limit_usd),
      allow_paid: Boolean(budget.data?.allow_paid),
      max_interview_rounds: Number(budget.data?.max_interview_rounds ?? 3),
    },
    usage: { limitUsd: Number(u?.limit_usd ?? 0), spentUsd: Number(u?.spent_usd ?? 0), reservedUsd: Number(u?.reserved_usd ?? 0) },
    models: (registry.data ?? []).map((m) => ({
      modelId: m.model_id as string,
      provider: m.provider as string,
      name: m.display_name as string,
      priceIn: Number(m.price_input_per_mtok),
      priceOut: Number(m.price_output_per_mtok),
      freeTier: m.free_tier_status as string,
      available: m.available as boolean,
      enabled: m.enabled as boolean,
      dataAccepted: m.data_policy_accepted as boolean,
      verifiedAt: m.last_verified_at as string,
    })),
    members: (members.data ?? []).map((m) => ({ userId: m.user_id as string, role: m.role as string, joinedAt: m.joined_at as string, name: nameOf.get(m.user_id as string) ?? "Member" })),
    memory: (memory.data ?? []).map((e) => ({ id: e.id as string, mine: e.user_id === viewer.userId, kind: e.kind as string, content: e.content as string, shared: e.shared_with_team as boolean, updatedAt: e.updated_at as string })),
    invitations: ((invitations.data ?? []) as { id: string; email: string; expires_at: string; accepted_at: string | null; revoked_at: string | null }[]).map((i) => ({
      id: i.id,
      email: i.email,
      status: i.accepted_at ? "accepted" : i.revoked_at ? "revoked" : Date.parse(i.expires_at) < Date.now() ? "expired" : "open",
      expiresAt: i.expires_at,
    })),
    gateway: { configured: aiGatewayConfigured(), status: ((credentials.data ?? []) as { status: string; last_checked_at: string | null }[])[0] ?? null },
  };

  return <SettingsView data={data} />;
}
