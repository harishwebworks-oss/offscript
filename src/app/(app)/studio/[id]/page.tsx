import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Studio } from "@/components/studio/studio";
import { getDb, getViewer } from "@/lib/session.server";
import { loadSnapshot } from "@/lib/workflow/snapshot";

export const metadata: Metadata = { title: "Session" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await getViewer();
  const snapshot = await loadSnapshot(await getDb(), id, viewer.userId);
  if (!snapshot) notFound();
  return <Studio key={id} conversationId={id} initial={snapshot} />;
}
