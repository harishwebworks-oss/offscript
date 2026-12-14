import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui";
import { getDb, getViewer } from "@/lib/session.server";

export const metadata: Metadata = { title: "Library" };

type Row = {
  id: string;
  title: string;
  owner_id: string;
  visibility: string;
  updated_at: string;
  workflow_runs: { conversation_id: string } | { conversation_id: string }[] | null;
  prompt_versions: { version: number; release_status: string; testing_status: string }[];
};

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await getViewer();
  const db = await getDb();
  const { q } = await searchParams;
  const term = (q ?? "").trim().slice(0, 100);

  let query = db
    .from("prompts")
    .select("id, title, owner_id, visibility, updated_at, workflow_runs(conversation_id), prompt_versions(version, release_status, testing_status)")
    .eq("workspace_id", viewer.workspace!.id)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (term) query = query.ilike("title", `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  const { data, error } = await query;
  const rows = (data ?? []) as Row[];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[56rem] px-5 py-10 sm:px-8">
        <h1 className="font-display text-[2.1rem] text-ink">Library</h1>
        <p className="mt-2 text-ink-2">Every prompt you've produced, plus those teammates have shared with the workspace.</p>

        <form className="mt-8" role="search">
          <label htmlFor="q" className="sr-only">
            Search prompts by title
          </label>
          <input
            id="q"
            name="q"
            defaultValue={term}
            placeholder="Search by title"
            className="h-10 w-full max-w-sm rounded-[var(--radius-md)] border border-rule-strong bg-surface px-3 text-base text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
        </form>

        {error ? <p className="mt-6 text-danger">{error.message}</p> : null}

        {rows.length === 0 ? (
          <div className="mt-12 max-w-md">
            <p className="text-ink">{term ? `No prompts match “${term}”.` : "No prompts yet."}</p>
            <p className="mt-1 text-ink-2">{term ? "Try a shorter search." : "Finished Studio sessions land here automatically, with their full version history."}</p>
            {!term ? (
              <Link href="/studio" className="mt-5 inline-flex h-10 items-center rounded-[var(--radius-md)] bg-accent px-4 font-medium text-accent-ink">
                Start a session
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="mt-8 divide-y divide-rule border-y border-rule">
            {rows.map((p) => {
              const latest = [...p.prompt_versions].sort((a, b) => b.version - a.version)[0];
              const run = Array.isArray(p.workflow_runs) ? p.workflow_runs[0] : p.workflow_runs;
              const href = run ? `/studio/${run.conversation_id}` : null;
              const inner = (
                <div className="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-center sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg text-ink">{p.title}</p>
                    <p className="text-sm text-ink-3">
                      {latest ? `Version ${latest.version}` : "No versions"}, updated <LocalTime iso={p.updated_at} mode="date" />
                      {p.owner_id !== viewer.userId ? ", shared by a teammate" : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {latest?.release_status === "stale" ? <Badge tone="danger">Out of date</Badge> : latest ? <Badge tone="warn">Draft</Badge> : null}
                    {p.visibility === "workspace" ? <Badge>Shared</Badge> : null}
                  </div>
                </div>
              );
              return <li key={p.id}>{href ? <Link href={href} className="block hover:bg-sunken -mx-3 px-3 rounded-[var(--radius-sm)]">{inner}</Link> : inner}</li>;
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
