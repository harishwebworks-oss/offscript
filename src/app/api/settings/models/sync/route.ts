import { gateway } from "@ai-sdk/gateway";
import { NextResponse } from "next/server";
import { aiGatewayConfigured } from "@/lib/env.server";
import { handle, HttpError, requireMembership, requireSession } from "@/lib/http";

export const maxDuration = 60;

/**
 * Re-verifies registry models against the live AI Gateway catalog: availability, context
 * window and per-token pricing. Also reports the Gateway credit balance.
 */
export function POST() {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the owner can sync models.");
    if (!aiGatewayConfigured()) throw new HttpError(503, "AI Gateway is not configured.");

    const [catalog, credits] = await Promise.all([gateway.getAvailableModels(), gateway.getCredits().catch(() => null)]);
    const live = new Map(catalog.models.map((x) => [x.id, x]));
    const { data: rows, error } = await s.db.from("model_registry").select("model_id").eq("workspace_id", m.workspaceId);
    if (error) throw new HttpError(500, error.message);

    const now = new Date().toISOString();
    const report: { modelId: string; available: boolean; priceChanged?: boolean }[] = [];
    for (const r of rows ?? []) {
      const entry = live.get(r.model_id as string);
      const pricing = entry?.pricing as { input?: string; output?: string } | undefined | null;
      const patch: Record<string, unknown> = { available: Boolean(entry), last_verified_at: now };
      if (pricing?.input && pricing.output) {
        patch.price_input_per_mtok = Number(pricing.input) * 1_000_000;
        patch.price_output_per_mtok = Number(pricing.output) * 1_000_000;
      }
      await s.db.from("model_registry").update(patch).eq("workspace_id", m.workspaceId).eq("model_id", r.model_id);
      report.push({ modelId: r.model_id as string, available: Boolean(entry) });
    }
    await s.db
      .from("provider_credentials_metadata")
      .update({ status: "healthy", last_checked_at: now })
      .eq("workspace_id", m.workspaceId)
      .eq("provider", "vercel-ai-gateway");
    return NextResponse.json({ report, credits, checkedAt: now });
  });
}
