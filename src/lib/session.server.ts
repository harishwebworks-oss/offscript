import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { readPublicEnv } from "@/lib/env";
import { createUserClient } from "@/lib/supabase/server";

export type Viewer = {
  userId: string;
  email: string;
  displayName: string;
  workspace: { id: string; name: string; role: "owner" | "member"; confidential: boolean } | null;
};

/** Resolves the signed-in person for server components, once per request. */
export const getViewer = cache(async (): Promise<Viewer> => {
  if (!readPublicEnv()) redirect("/setup");
  const db = await createUserClient();
  const { data } = await db!.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/sign-in");

  const [{ data: profile }, { data: member }] = await Promise.all([
    db!.from("profiles").select("display_name").eq("id", sub).maybeSingle(),
    db!
      .from("workspace_members")
      .select("role, workspaces(id, name, confidential)")
      .eq("user_id", sub)
      .order("joined_at")
      .limit(1)
      .maybeSingle(),
  ]);
  const ws = member ? ((Array.isArray(member.workspaces) ? member.workspaces[0] : member.workspaces) as { id: string; name: string; confidential: boolean } | null) : null;
  return {
    userId: sub,
    email: String(data.claims.email ?? ""),
    displayName: (profile?.display_name as string) || String(data.claims.email ?? "").split("@")[0] || "You",
    workspace: ws ? { id: ws.id, name: ws.name, role: member!.role as "owner" | "member", confidential: ws.confidential } : null,
  };
});

export async function getDb() {
  const db = await createUserClient();
  if (!db) redirect("/setup");
  return db;
}
