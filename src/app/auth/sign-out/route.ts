import { NextResponse } from "next/server";
import { createUserClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const db = await createUserClient();
  await db?.auth.signOut();
  return NextResponse.redirect(new URL("/sign-in", req.url), { status: 303 });
}
