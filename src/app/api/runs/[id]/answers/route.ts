import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody, requireSession, uuid } from "@/lib/http";
import { answerSchema } from "@/lib/workflow/context";
import { submitAnswers } from "@/lib/workflow/orchestrator";

const body = z.object({
  round: z.number().int().min(1),
  answers: z.record(z.string().regex(/^q[0-9]+$/), answerSchema),
  note: z.string().max(4000).default(""),
});

/** Submit or edit the answers for one interview round. Editing re-opens the requirements. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const { round, answers, note } = await parseBody(req, body);
    const run = await submitAnswers(s, id, round, answers, note);
    return NextResponse.json({ state: run.state });
  });
}
