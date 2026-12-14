import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody, requireSession, uuid } from "@/lib/http";
import { control } from "@/lib/workflow/orchestrator";

const body = z.object({ action: z.enum(["cancel", "resume"]) });

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const id = uuid.parse((await params).id);
    const { action } = await parseBody(req, body);
    const run = await control(s, id, action);
    return NextResponse.json({ state: run.state });
  });
}
