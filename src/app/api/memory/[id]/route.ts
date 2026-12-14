import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireSession, uuid } from "@/lib/http";

const body = z.object({ content: z.string().trim().min(1).max(4000).optional(), shared_with_team: z.boolean().optional() });

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const patch = await parseBody(req, body);
    const { data, error } = await s.db.from("memory_entries").update(patch).eq("id", id).eq("user_id", s.userId).select("id");
    if (error) throw new HttpError(400, error.message);
    if (!data?.length) throw new HttpError(404, "Memory entry not found.");
    return NextResponse.json({ ok: true });
  });
}

export function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const { data, error } = await s.db.from("memory_entries").delete().eq("id", id).eq("user_id", s.userId).select("id");
    if (error) throw new HttpError(400, error.message);
    if (!data?.length) throw new HttpError(404, "Memory entry not found.");
    return NextResponse.json({ deleted: true });
  });
}
