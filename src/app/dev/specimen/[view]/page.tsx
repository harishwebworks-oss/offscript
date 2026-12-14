import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { Studio } from "@/components/studio/studio";
import { specimenApproval, specimenComplete, specimenInterview } from "../../../../../tests/fixtures/turf-session";

/**
 * Design specimen for reviewing Studio layouts without a database. Development only:
 * production builds return 404, and the fixture is clearly fictional session data.
 */
export default async function Specimen({ params }: { params: Promise<{ view: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view } = await params;
  const snap = view === "interview" ? specimenInterview : view === "approval" ? specimenApproval : view === "complete" ? specimenComplete : null;
  if (!snap) notFound();
  return (
    <AppShell
      viewer={{ name: "Specimen viewer", email: "specimen@example.test", workspace: "Specimen", role: "owner" }}
      sessions={[
        { id: snap.conversation.id, title: snap.conversation.title, updatedAt: new Date().toISOString(), state: snap.run.state },
        { id: "x1", title: "Chips brand product descriptions", updatedAt: new Date().toISOString(), state: "AWAITING_USER_APPROVAL" },
        { id: "x2", title: "Debug: image prompt keeps adding text", updatedAt: new Date().toISOString(), state: "PAUSED" },
      ]}
    >
      <Studio conversationId={snap.conversation.id} initial={snap} />
    </AppShell>
  );
}
