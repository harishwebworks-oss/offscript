import { NextResponse } from "next/server";
import { z } from "zod";
import { readServerEnv } from "@/lib/env.server";
import { handle, HttpError, parseBody, rateLimit, requireMembership, requireSession } from "@/lib/http";
import { newInviteToken } from "@/lib/workspace/tokens";

const MAX_MEMBERS = 5;
const body = z.object({ email: z.email().transform((v) => v.toLowerCase()) });

/** Owner creates an invitation. The link is returned once and never stored in readable form. */
export function POST(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    rateLimit(`invite:${s.userId}`, 10);
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the workspace owner can invite people.");
    const env = readServerEnv();
    if (!env) throw new HttpError(503, "OFFSCRIPT_APP_URL is not configured.");
    const { email } = await parseBody(req, body);

    const [{ count: members }, { count: open }] = await Promise.all([
      s.db.from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", m.workspaceId),
      s.db
        .from("invitations")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", m.workspaceId)
        .is("accepted_at", null)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString()),
    ]);
    if ((members ?? 0) + (open ?? 0) >= MAX_MEMBERS) {
      throw new HttpError(409, `The private team is limited to ${MAX_MEMBERS} people, including open invitations.`);
    }

    const { token, hash } = newInviteToken();
    const { error } = await s.db.from("invitations").insert({
      workspace_id: m.workspaceId,
      email,
      token_hash: hash,
      invited_by: s.userId,
      expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    });
    if (error) {
      throw new HttpError(400, error.code === "23505" ? "There is already an open invitation for this email." : error.message);
    }
    await s.db.rpc("record_audit", { p_workspace: m.workspaceId, p_action: "invitation.created", p_target_type: "invitation", p_target_id: email, p_metadata: {} });
    return NextResponse.json({ link: `${env.OFFSCRIPT_APP_URL.replace(/\/$/, "")}/invite/${token}`, email }, { status: 201 });
  });
}

export function GET() {
  return handle(async () => {
    const s = await requireSession();
    const m = await requireMembership(s);
    if (m.role !== "owner") throw new HttpError(403, "Only the workspace owner can see invitations.");
    const { data, error } = await s.db
      .from("invitations")
      .select("id, email, expires_at, accepted_at, revoked_at, created_at")
      .eq("workspace_id", m.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new HttpError(500, error.message);
    return NextResponse.json({ invitations: data });
  });
}
