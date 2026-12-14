import type { ReactNode } from "react";
import { AppShell, type SessionLink } from "@/components/shell/app-shell";
import { Notice, Wordmark } from "@/components/ui";
import { getDb, getViewer } from "@/lib/session.server";
import type { WorkflowState } from "@/lib/workflow/machine";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer.workspace) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6">
        <Wordmark />
        <Notice tone="warn" title="No workspace yet">
          {viewer.email} is signed in but isn't a member of a workspace. Ask the owner for an invitation, or if you were removed, for a new one.
        </Notice>
        <form action="/auth/sign-out" method="post">
          <button className="text-sm text-ink-2 underline">Sign out</button>
        </form>
      </main>
    );
  }

  const db = await getDb();
  const { data } = await db
    .from("conversations")
    .select("id, title, updated_at, workflow_runs(state)")
    .eq("workspace_id", viewer.workspace.id)
    .eq("owner_id", viewer.userId)
    .order("updated_at", { ascending: false })
    .limit(40);

  const sessions: SessionLink[] = (data ?? []).map((c) => {
    const runs = c.workflow_runs as { state: WorkflowState }[] | { state: WorkflowState } | null;
    const state = Array.isArray(runs) ? runs[0]?.state : runs?.state;
    return { id: c.id as string, title: c.title as string, updatedAt: c.updated_at as string, state: state ?? "INPUT_RECEIVED" };
  });

  return (
    <AppShell
      viewer={{ name: viewer.displayName, email: viewer.email, workspace: viewer.workspace.name, role: viewer.workspace.role }}
      sessions={sessions}
    >
      {children}
    </AppShell>
  );
}
