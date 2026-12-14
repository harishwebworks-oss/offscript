import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireMembership, requireSession } from "@/lib/http";

const body = z.object({ name: z.string().trim().min(1).max(80).optional(), confidential: z.boolean().optional() });

export function PATCH(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the owner can change workspace settings.");
    const patch = await parseBody(req, body);
    const { error } = await s.db.from("workspaces").update(patch).eq("id", m.workspaceId);
    if (error) throw new HttpError(400, error.message);
    await s.db.rpc("record_audit", { p_workspace: m.workspaceId, p_action: "workspace.updated", p_target_type: "workspace", p_target_id: m.workspaceId, p_metadata: patch });
    return NextResponse.json({ ok: true });
  });
}
