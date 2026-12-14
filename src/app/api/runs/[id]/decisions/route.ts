import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody, requireSession, uuid } from "@/lib/http";
import { decide } from "@/lib/workflow/orchestrator";

const body = z.object({
  decisionId: z.uuid(),
  verdict: z.enum(["approved", "rejected"]),
  note: z.string().max(2000).default(""),
});

/** Record an explicit approval or rejection. Silence is never treated as approval. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const { decisionId, verdict, note } = await parseBody(req, body);
    const run = await decide(s, id, decisionId, verdict, note);
    return NextResponse.json({ state: run.state });
  });
}
