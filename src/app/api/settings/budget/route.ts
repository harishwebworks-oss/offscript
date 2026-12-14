import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireMembership, requireSession } from "@/lib/http";

const body = z.object({
  monthly_limit_usd: z.number().min(0).max(10_000).optional(),
  free_allowance_usd: z.number().min(0).max(1_000).optional(),
  per_user_monthly_limit_usd: z.number().min(0).max(10_000).nullable().optional(),
  allow_paid: z.boolean().optional(),
  max_interview_rounds: z.number().int().min(1).max(6).optional(),
  max_refinement_rounds: z.number().int().min(0).max(5).optional(),
  /** Enabling paid usage is a major decision and must be confirmed explicitly. */
  confirm_paid: z.literal(true).optional(),
});

export function PATCH(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the owner can change the budget.");
    const { confirm_paid, ...patch } = await parseBody(req, body);
    if (patch.allow_paid === true && !confirm_paid) {
      throw new HttpError(400, "Turning on paid usage needs explicit confirmation.", "confirmation_required");
    }
    const { data, error } = await s.db
      .from("budget_policies")
      .update({ ...patch, updated_by: s.userId })
      .eq("workspace_id", m.workspaceId)
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);
    await s.db.rpc("record_audit", { p_workspace: m.workspaceId, p_action: "budget.updated", p_target_type: "budget", p_target_id: m.workspaceId, p_metadata: patch });
    return NextResponse.json({ budget: data });
  });
}
