import { NextResponse } from "next/server";
import { z } from "zod";
import { readServerEnv } from "@/lib/env.server";
import { handle, HttpError, parseBody, rateLimit } from "@/lib/http";
import { createServiceClient } from "@/lib/supabase/server";
import { safeEqual } from "@/lib/workspace/tokens";
import { createWorkspace } from "@/lib/workspace/seed";

const body = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  password: z.string().min(12, "Use at least 12 characters.").max(200),
  displayName: z.string().trim().min(1).max(80),
  workspaceName: z.string().trim().min(1).max(80),
});

/**
 * One-time owner setup. Works only while no workspace exists, and only for the email in
 * OFFSCRIPT_OWNER_EMAIL. After that, accounts are created exclusively through invitations.
 */
export function POST(req: Request) {
  return handle(async () => {
    rateLimit(`bootstrap:${req.headers.get("x-forwarded-for") ?? "local"}`, 5);
    const env = readServerEnv();
    const admin = createServiceClient();
    if (!env || !admin) throw new HttpError(503, "Server configuration is incomplete. See the setup checklist.", "not_configured");
    const input = await parseBody(req, body);

    const { count } = await admin.from("workspaces").select("id", { count: "exact", head: true });
    if ((count ?? 0) > 0) throw new HttpError(409, "Setup is already complete. Sign in instead.", "already_bootstrapped");
    if (!safeEqual(input.email, env.OFFSCRIPT_OWNER_EMAIL)) {
      throw new HttpError(403, "This email is not the configured owner. OFFSCRIPT is invite-only.", "not_owner");
    }

    const { data: created, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { display_name: input.displayName },
    });
    if (error || !created.user) throw new HttpError(400, error?.message ?? "Could not create the owner account.");

    await createWorkspace(admin, created.user.id, input.workspaceName);
    return NextResponse.json({ ok: true }, { status: 201 });
  });
}
