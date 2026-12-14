import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, HttpError, parseBody, rateLimit } from "@/lib/http";
import { createServiceClient } from "@/lib/supabase/server";
import { hashToken } from "@/lib/workspace/tokens";

const body = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This invitation link is malformed."),
  password: z.string().min(12, "Use at least 12 characters.").max(200),
  displayName: z.string().trim().min(1).max(80),
});

/** Accept an invitation: creates the account for the invited email and joins the workspace. */
export function POST(req: Request) {
  return handle(async () => {
    rateLimit(`accept:${req.headers.get("x-forwarded-for") ?? "local"}`, 10);
    const admin = createServiceClient();
    if (!admin) throw new HttpError(503, "Server configuration is incomplete.", "not_configured");
    const { token, password, displayName } = await parseBody(req, body);

    const { data: inv } = await admin
      .from("invitations")
      .select("id, workspace_id, email, role, expires_at, accepted_at, revoked_at")
      .eq("token_hash", hashToken(token))
      .maybeSingle();
    if (!inv || inv.revoked_at) throw new HttpError(404, "This invitation is not valid. Ask the workspace owner for a new link.");
    if (inv.accepted_at) throw new HttpError(409, "This invitation was already used. Sign in instead.");
    if (Date.parse(inv.expires_at) < Date.now()) throw new HttpError(410, "This invitation has expired. Ask for a new link.");

    const { data: created, error } = await admin.auth.admin.createUser({
      email: inv.email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error || !created.user) {
      throw new HttpError(400, error?.message.includes("already") ? "An account with this email already exists. Sign in instead." : error?.message ?? "Could not create the account.");
    }

    const { error: memberErr } = await admin.from("workspace_members").insert({ workspace_id: inv.workspace_id, user_id: created.user.id, role: inv.role });
    if (memberErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      throw new HttpError(500, "Could not join the workspace. The invitation is still valid; try again.");
    }
    await admin.from("invitations").update({ accepted_at: new Date().toISOString(), accepted_by: created.user.id }).eq("id", inv.id);
    await admin.from("audit_events").insert({ workspace_id: inv.workspace_id, actor_id: created.user.id, action: "invitation.accepted", target_type: "invitation", target_id: inv.id });
    return NextResponse.json({ email: inv.email }, { status: 201 });
  });
}

/** Look up an invitation's email for the acceptance form without revealing anything else. */
export function GET(req: Request) {
  return handle(async () => {
    rateLimit(`accept-get:${req.headers.get("x-forwarded-for") ?? "local"}`, 20);
    const admin = createServiceClient();
    if (!admin) throw new HttpError(503, "Server configuration is incomplete.", "not_configured");
    const token = new URL(req.url).searchParams.get("token") ?? "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpError(400, "This invitation link is malformed.");
    const { data: inv } = await admin
      .from("invitations")
      .select("email, expires_at, accepted_at, revoked_at, workspaces(name)")
      .eq("token_hash", hashToken(token))
      .maybeSingle();
    if (!inv || inv.revoked_at) throw new HttpError(404, "This invitation is not valid.");
    const ws = (Array.isArray(inv.workspaces) ? inv.workspaces[0] : inv.workspaces) as { name: string } | null;
    return NextResponse.json({
      email: inv.email,
      workspace: ws?.name ?? "OFFSCRIPT",
      status: inv.accepted_at ? "accepted" : Date.parse(inv.expires_at) < Date.now() ? "expired" : "open",
    });
  });
}
