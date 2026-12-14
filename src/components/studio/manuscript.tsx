"use client";
import { useMemo, useState } from "react";
import { Badge, Button, cx, Icon } from "@/components/ui";
import type { PromptVersionView } from "@/lib/workflow/snapshot";
import type { Snapshot, StreamState } from "./studio";

const TESTING_LABEL: Record<string, string> = {
  execution_tested: "Execution tested",
  partially_execution_tested: "Partially execution tested",
  cross_reviewed_only: "Cross-reviewed only",
  static_review_only: "Static review only",
  testing_unavailable: "Testing unavailable",
};

type Line = { n: number; text: string; heading: boolean; refs: string[] };

/**
 * Pins each covered requirement to the line where the coverage check found it: the heading
 * it named, else the first line containing its quoted words. Uncovered refs pin nowhere.
 */
function layoutLines(body: string, trace: PromptVersionView["trace"]): { lines: Line[]; unplaced: string[] } {
  const lines: Line[] = body.split("\n").map((text, i) => ({ n: i + 1, text, heading: /^#{1,4}\s/.test(text), refs: [] }));
  const unplaced: string[] = [];
  const norm = (s: string) => s.toLowerCase().replace(/[#*`"“”]/g, "").replace(/\s+/g, " ").trim();
  for (const t of trace) {
    if (!t.covered) continue;
    const where = norm(t.where);
    if (!where) {
      unplaced.push(t.ref);
      continue;
    }
    // Exact heading first, then the most specific heading the location mentions.
    const headings = lines.filter((l) => l.heading);
    let hit =
      headings.find((l) => norm(l.text) === where) ??
      headings
        .filter((l) => where.includes(norm(l.text)) || norm(l.text).includes(where))
        .sort((a, b) => norm(b.text).length - norm(a.text).length)[0];
    if (!hit) hit = lines.find((l) => l.text.trim() && norm(l.text).includes(where.slice(0, 60)));
    if (hit) hit.refs.push(t.ref);
    else unplaced.push(t.ref);
  }
  return { lines, unplaced };
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "prompt";
}

export function Manuscript({ snap, prompt }: { snap: Snapshot; prompt: PromptVersionView }) {
  const [copied, setCopied] = useState(false);
  const { lines, unplaced } = useMemo(() => layoutLines(prompt.body, prompt.trace), [prompt.body, prompt.trace]);
  const reqByRef = useMemo(() => new Map(snap.requirements.map((r) => [r.ref, r])), [snap.requirements]);
  const stale = prompt.releaseStatus === "stale";
  const gates = prompt.validation?.gates ?? [];
  const skipped = snap.steps.filter((s) => s.status === "skipped" && typeof s.output.reason === "string" && s.output.reason !== "Not needed for this request." && s.output.reason !== "No reviews to reconcile.");
  const uncovered = prompt.trace.filter((t) => !t.covered).map((t) => t.ref);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const exportJson = () =>
    download(
      `${slug(prompt.title)}-v${prompt.version}.json`,
      "application/json",
      JSON.stringify(
        {
          title: prompt.title,
          version: prompt.version,
          objectiveSummary: prompt.objectiveSummary,
          masterPrompt: prompt.body,
          executionStrategy: prompt.executionStrategy,
          requirements: snap.requirements.map((r) => ({ ref: r.ref, section: r.section, classification: r.classification, source: r.source, statement: r.statement })),
          requirementTrace: prompt.trace,
          releaseChecks: prompt.validation,
          testingStatus: TESTING_LABEL[prompt.testingStatus] ?? prompt.testingStatus,
          releaseStatus: prompt.releaseStatus,
          notPerformed: skipped.map((s) => s.output.reason),
          model: prompt.modelId,
          createdAt: prompt.createdAt,
        },
        null,
        2,
      ),
    );

  const exportMarkdown = () =>
    download(
      `${slug(prompt.title)}-v${prompt.version}.md`,
      "text/markdown",
      [
        `# ${prompt.title}`,
        `> ${prompt.objectiveSummary}`,
        `Version ${prompt.version}. ${prompt.releaseStatus === "draft" ? "Draft" : prompt.releaseStatus}. ${TESTING_LABEL[prompt.testingStatus]}.`,
        "## Master prompt",
        "```markdown",
        prompt.body,
        "```",
        prompt.executionStrategy ? `## Execution strategy\n\n${prompt.executionStrategy}` : "",
        gates.length ? `## Release checks\n\n${gates.map((g) => `- ${g.status.toUpperCase()}: ${g.label}. ${g.detail}`).join("\n")}` : "",
        skipped.length ? `## Not performed\n\n${skipped.map((s) => `- ${String(s.output.reason)}`).join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    );

  return (
    <article className="animate-settle" aria-labelledby="manuscript-title">
      <p className="text-sm text-ink-3">Master prompt</p>
      <h2 id="manuscript-title" className="mt-1 font-display text-[1.9rem] leading-[2.3rem] tracking-[-0.01em] text-ink">
        {prompt.title}
      </h2>
      <p className="mt-2 max-w-[38rem] text-ink-2">{prompt.objectiveSummary}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {stale ? (
          <Badge tone="danger" title="Requirements changed after this version was written">Out of date</Badge>
        ) : (
          <Badge tone="warn" title="Not independently reviewed by separate models">Draft</Badge>
        )}
        <Badge>{TESTING_LABEL[prompt.testingStatus] ?? prompt.testingStatus}</Badge>
        <Badge>Version {prompt.version}</Badge>
        {prompt.validation ? (
          <Badge tone={prompt.validation.passed ? "ok" : "danger"}>{prompt.validation.passed ? "Release checks passed" : "Release checks failed"}</Badge>
        ) : null}
      </div>

      <div className="sticky top-0 z-10 -mx-1 mt-6 flex flex-wrap items-center gap-2 border-b border-rule bg-canvas px-1 py-2">
        <Button variant="primary" size="sm" onClick={copy}>
          <Icon.copy className="size-4" />
          {copied ? "Copied" : "Copy prompt"}
        </Button>
        <Button size="sm" onClick={() => download(`${slug(prompt.title)}-v${prompt.version}.txt`, "text/plain", prompt.body)}>
          Plain text
        </Button>
        <Button size="sm" onClick={exportMarkdown}>
          Markdown
        </Button>
        <Button size="sm" onClick={exportJson}>
          JSON
        </Button>
      </div>

      {/* The manuscript: numbered lines, requirement marks in the margin. */}
      <div className="mt-3 overflow-hidden rounded-[var(--radius-md)] border border-rule bg-prompt">
        <ol className="py-3 font-mono text-[0.8125rem] leading-[1.7]" aria-label="Prompt text">
          {lines.map((l) => (
            <li key={l.n} className="grid grid-cols-[2.75rem_minmax(0,1fr)] sm:grid-cols-[3rem_minmax(0,1fr)_5.5rem]">
              <span className="select-none pr-3 text-right text-ink-3/70" aria-hidden>
                {l.n}
              </span>
              <span className={cx("min-w-0 whitespace-pre-wrap break-words pr-3", l.heading ? "font-medium text-ink" : "text-ink-2")}>
                {l.text || " "}
                {l.refs.length ? (
                  <span className="sm:hidden">
                    {" "}
                    {l.refs.map((r) => (
                      <span key={r} className="ml-1 text-[0.7rem] text-accent">
                        {r}
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>
              <span className="hidden sm:flex flex-wrap content-start gap-1 border-l border-rule pl-2" aria-hidden={!l.refs.length}>
                {l.refs.map((r) => (
                  <span key={r} title={reqByRef.get(r)?.statement} className="cursor-help rounded-[2px] bg-accent-soft px-1 text-[0.68rem] leading-[1.35rem] text-accent">
                    {r}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-2 text-xs text-ink-3">
        Margin marks show where each requirement is addressed, as judged by the coverage check{prompt.modelId ? `; written by ${prompt.modelId}` : ""}.
        {unplaced.length ? ` Covered but not pinned to a line: ${unplaced.join(", ")}.` : ""}
        {uncovered.length ? ` Not covered: ${uncovered.join(", ")}.` : ""}
      </p>

      {prompt.executionStrategy ? (
        <section className="mt-10">
          <h3 className="font-display text-xl text-ink">How to use it</h3>
          <div className="mt-3 whitespace-pre-wrap text-ink-2 leading-7">{prompt.executionStrategy}</div>
        </section>
      ) : null}

      {gates.length ? (
        <section className="mt-10">
          <h3 className="font-display text-xl text-ink">Release checks</h3>
          <p className="mt-1 text-sm text-ink-3">Deterministic checks run in code. A failed critical check keeps the prompt a draft regardless of anything else.</p>
          <ul className="mt-4 divide-y divide-rule border-y border-rule">
            {gates.map((g) => (
              <li key={g.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 py-2.5 text-sm">
                <GateGlyph status={g.status} />
                <div>
                  <p className="text-ink">
                    {g.label}
                    {g.critical ? null : <span className="ml-2 text-xs text-ink-3">advisory</span>}
                  </p>
                  <p className="text-ink-3">{g.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {skipped.length ? (
        <section className="mt-10">
          <h3 className="font-display text-xl text-ink">Not done for this draft</h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink-2">
            {skipped.map((s) => (
              <li key={s.id} className="border-l-2 border-rule-strong pl-3">
                {String(s.output.reason)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

function GateGlyph({ status }: { status: "pass" | "fail" | "warn" }) {
  const label = status === "pass" ? "Passed" : status === "fail" ? "Failed" : "Warning";
  return (
    <span role="img" aria-label={label} className={cx("mt-0.5 flex size-5 items-center justify-center rounded-full text-[0.7rem] font-semibold", status === "pass" && "bg-ok-soft text-ok", status === "fail" && "bg-danger-soft text-danger", status === "warn" && "bg-warn-soft text-warn")}>
      {status === "pass" ? "✓" : status === "fail" ? "✕" : "!"}
    </span>
  );
}

export function StreamingManuscript({ stream, title }: { stream: StreamState; title: string | null }) {
  return (
    <article aria-busy={stream.active} aria-label="Prompt being written">
      <p className="text-sm text-ink-3">{stream.active ? "Writing the master prompt" : "Partial draft"}{stream.modelId ? ` with ${stream.modelId}` : ""}</p>
      {title ? <h2 className="mt-1 font-display text-[1.9rem] leading-[2.3rem] text-ink">{title}</h2> : null}
      <div className="mt-5 rounded-[var(--radius-md)] border border-rule bg-prompt px-4 py-3">
        <pre className={cx("whitespace-pre-wrap break-words font-mono text-[0.8125rem] leading-[1.7] text-ink-2", stream.active && "stream-caret")}>{stream.text}</pre>
      </div>
      {!stream.active && stream.text ? <p className="mt-2 text-sm text-ink-3">Writing stopped before the draft was complete. Retry to write it again.</p> : null}
    </article>
  );
}
