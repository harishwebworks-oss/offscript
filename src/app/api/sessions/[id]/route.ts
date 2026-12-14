import { NextResponse } from "next/server";
import { handle, HttpError, requireSession, uuid } from "@/lib/http";
import { loadSnapshot } from "@/lib/workflow/snapshot";

export function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const snap = await loadSnapshot(s.db, id, s.userId);
    if (!snap) throw new HttpError(404, "Session not found.");
    return NextResponse.json(snap, { headers: { "Cache-Control": "no-store" } });
  });
}

/** Delete a session. Cascades to its messages, workflow, requirements and decisions. */
export function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const { error, count } = await s.db.from("conversations").delete({ count: "exact" }).eq("id", id).eq("owner_id", s.userId);
    if (error) throw new HttpError(400, error.message);
    if (!count) throw new HttpError(404, "Session not found.");
    return NextResponse.json({ deleted: true });
  });
}
