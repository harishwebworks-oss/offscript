import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, requireMembership, requireSession } from "@/lib/http";

const SECRET_LIKE = /(sk-[A-Za-z0-9]{16,}|sb_secret_|eyJ[A-Za-z0-9_-]{20,}\.|-----BEGIN [A-Z ]*PRIVATE KEY|password\s*[:=])/i;

const body = z.object({
  kind: z.enum(["preference", "project_context", "decision", "team_knowledge"]),
  content: z.string().trim().min(1).max(4000),
  shared_with_team: z.boolean().default(false),
});

/** List your memory and anything teammates chose to share. ?export=1 downloads your own as JSON. */
export function GET(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const exportMine = new URL(req.url).searchParams.get("export") === "1";
    let q = s.db.from("memory_entries").select("id, user_id, kind, content, shared_with_team, created_at, updated_at").eq("workspace_id", m.workspaceId);
    if (exportMine) q = q.eq("user_id", s.userId);
    const { data, error } = await q.order("updated_at", { ascending: false });
    if (error) throw new HttpError(500, error.message);
    if (exportMine) {
      return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), memory: data }, null, 2), {
        headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="offscript-memory.json"' },
      });
    }
    return NextResponse.json({ memory: (data ?? []).map((e) => ({ ...e, mine: e.user_id === s.userId })) });
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const input = await parseBody(req, body);
    if (SECRET_LIKE.test(input.content)) {
      throw new HttpError(400, "That looks like a password, key or token. Memory never stores credentials.", "secret_rejected");
    }
    const { data, error } = await s.db
      .from("memory_entries")
      .insert({ ...input, workspace_id: m.workspaceId, user_id: s.userId })
      .select("id")
      .single();
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ id: data.id }, { status: 201 });
  });
}

/** Clear all of your own memory in this workspace. */
export function DELETE() {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const { error, count } = await s.db.from("memory_entries").delete({ count: "exact" }).eq("workspace_id", m.workspaceId).eq("user_id", s.userId);
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ deleted: count ?? 0 });
  });
}
