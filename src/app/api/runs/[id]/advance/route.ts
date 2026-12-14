import { NextResponse } from "next/server";
import { aiGatewayConfigured } from "@/lib/env.server";
import { handle, HttpError, rateLimit, requireSession, uuid } from "@/lib/http";
import { advance } from "@/lib/workflow/orchestrator";

export const maxDuration = 300;

/** Runs automatic stages until the session needs the person, needs to stream, or finishes. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    rateLimit(`advance:${s.userId}`, 30);
    if (!aiGatewayConfigured()) throw new HttpError(503, "AI Gateway is not configured. The workspace owner needs to add AI_GATEWAY_API_KEY.", "ai_not_configured");
    const id = uuid.parse((await params).id);
    const result = await advance(s, id, req.signal);
    return NextResponse.json(result);
  });
}
