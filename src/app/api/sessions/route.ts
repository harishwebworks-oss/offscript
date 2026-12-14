import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, rateLimit, requireMembership, requireSession } from "@/lib/http";

const body = z.object({
  input: z.string().trim().min(1, "Write something to start with — even one word works.").max(20_000),
  outputLanguage: z.string().regex(/^[a-z]{2}(-[A-Za-z]{2,4})?$/).default("en"),
  temporary: z.boolean().default(false),
  projectId: z.uuid().nullable().default(null),
});

function titleFrom(input: string): string {
  const line = input.split("\n").find((l) => l.trim())?.trim() ?? "Untitled session";
  return line.length > 64 ? `${line.slice(0, 61).trimEnd()}…` : line;
}

/** Start a Prompt Studio session: conversation, first message and workflow run. */
export function POST(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    rateLimit(`sessions:${s.userId}`, 10);
    const m = await requireMembership(s);
    const { input, outputLanguage, temporary, projectId } = await parseBody(req, body, 100_000);

    const { data: conv, error: convErr } = await s.db
      .from("conversations")
      .insert({ workspace_id: m.workspaceId, owner_id: s.userId, title: titleFrom(input), is_temporary: temporary, output_language: outputLanguage, project_id: projectId })
      .select("id")
      .single();
    if (convErr) throw new HttpError(400, convErr.message);

    const { error: msgErr } = await s.db.from("messages").insert({
      conversation_id: conv.id,
      workspace_id: m.workspaceId,
      author_id: s.userId,
      role: "user",
      kind: "input",
      content: input,
    });
    if (msgErr) throw new HttpError(400, msgErr.message);

    const { data: run, error: runErr } = await s.db
      .from("workflow_runs")
      .insert({ workspace_id: m.workspaceId, conversation_id: conv.id, owner_id: s.userId, context: { input, outputLanguage, rounds: [], memory: [] } })
      .select("id")
      .single();
    if (runErr) throw new HttpError(400, runErr.message);

    return NextResponse.json({ conversationId: conv.id, runId: run.id }, { status: 201 });
  });
}

/** Recent sessions for the sidebar. */
export function GET() {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    const { data, error } = await s.db
      .from("conversations")
      .select("id, title, updated_at, visibility, workflow_runs(state)")
      .eq("workspace_id", m.workspaceId)
      .eq("owner_id", s.userId)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new HttpError(500, error.message);
    return NextResponse.json({ sessions: data });
  });
}
