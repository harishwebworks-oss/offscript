import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireMembership, requireSession } from "@/lib/http";

const body = z.object({ enabled: z.boolean().optional(), data_policy_accepted: z.boolean().optional() });

/** Owner enables a model or records acceptance of its data-handling terms. */
export function PATCH(req: Request, { params }: { params: Promise<{ modelId: string[] }> }) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the owner can change models.");
    const modelId = (await params).modelId.join("/");
    if (!/^[a-z0-9-]+\/[A-Za-z0-9._:-]+$/.test(modelId)) throw new HttpError(400, "Invalid model id.");
    const patch = await parseBody(req, body);
    const { data, error } = await s.db.from("model_registry").update(patch).eq("workspace_id", m.workspaceId).eq("model_id", modelId).select("model_id");
    if (error) throw new HttpError(400, error.message);
    if (!data?.length) throw new HttpError(404, "Model not in the registry.");
    await s.db.rpc("record_audit", { p_workspace: m.workspaceId, p_action: "model.updated", p_target_type: "model", p_target_id: modelId, p_metadata: patch });
    return NextResponse.json({ ok: true });
  });
}
