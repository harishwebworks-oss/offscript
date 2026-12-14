import { NextResponse } from "next/server";
import { handle, HttpError, requireMembership, requireSession, uuid } from "@/lib/http";

/** Owner removes a member. Their private content stays private and is not transferred. */
export function DELETE(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the owner can remove members.");
    const userId = uuid.parse((await params).userId);
    if (userId === s.userId) throw new HttpError(400, "You can't remove yourself as owner.");
    const { data, error } = await s.db.from("workspace_members").delete().eq("workspace_id", m.workspaceId).eq("user_id", userId).select("user_id");
    if (error) throw new HttpError(400, error.message);
    if (!data?.length) throw new HttpError(404, "Member not found.");
    await s.db.rpc("record_audit", { p_workspace: m.workspaceId, p_action: "member.removed", p_target_type: "user", p_target_id: userId, p_metadata: {} });
    return NextResponse.json({ removed: true });
  });
}
