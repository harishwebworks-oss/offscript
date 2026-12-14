import { NextResponse } from "next/server";
import { handle, HttpError, requireMembership, requireSession, uuid } from "@/lib/http";

/** Revoke an open invitation. */
export function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const id = uuid.parse((await params).id);
    const { data, error } = await s.db
      .from("invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("workspace_id", m.workspaceId)
      .is("accepted_at", null)
      .select("id");
    if (error) throw new HttpError(400, error.message);
    if (!data?.length) throw new HttpError(404, "Invitation not found or already used.");
    return NextResponse.json({ revoked: true });
  });
}
