import { NextResponse } from "next/server";
import { createUserClient } from "@/lib/supabase/server";

/** Completes email-link sign-in (PKCE code exchange) and returns to a same-origin path. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/studio";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/studio";
  const db = await createUserClient();
  if (code && db) {
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL("/sign-in?error=link", url.origin));
}
