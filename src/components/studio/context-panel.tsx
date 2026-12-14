"use client";
import { Badge, cx } from "@/components/ui";
import { HAPPY_PATH, STAGES, type WorkflowState } from "@/lib/workflow/machine";
import type { Snapshot } from "./studio";

export type PanelTab = "progress" | "requirements" | "routing";

const SECTION_LABEL: Record<string, string> = {
  objective: "Objective",
  background: "Background",
  audience: "Audience",
  deliverable: "Deliverables",
  constraint: "Constraints",
  reference: "References",
  technical: "Technical",
  functional: "Functional",
  non_functional: "Non-functional",
  design: "Design direction",
  acceptance: "Acceptance criteria",
  assumption: "Assumptions",
  out_of_scope: "Out of scope",
  unresolved: "Unresolved",
};

const CLASS_TONE: Record<string, "neutral" | "accent" | "warn" | "danger"> = {
  mandatory: "accent",
  recommended: "neutral",
  optional: "neutral",
  assumed: "warn",
  unresolved: "danger",
};

export function ContextPanel({ snap, tab, setTab, working }: { snap: Snapshot; tab: PanelTab; setTab: (t: PanelTab) => void; working: boolean }) {
  const tabs: { id: PanelTab; label: string }[] = [
    { id: "progress", label: "Progress" },
    { id: "requirements", label: `Requirements${snap.requirements.length ? ` ${snap.requirements.length}` : ""}` },
    { id: "routing", label: "Models" },
  ];
  return (
    <>
      <div className="flex h-14 shrink-0 items-end gap-1 border-b border-rule px-3" role="tablist" aria-label="Details">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cx("h-10 px-3 text-sm", tab === t.id ? "font-medium text-ink shadow-[inset_0_-2px_0_var(--c-accent)]" : "text-ink-3 hover:text-ink")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "progress" ? <Progress snap={snap} working={working} /> : null}
        {tab === "requirements" ? <Requirements snap={snap} /> : null}
        {tab === "routing" ? <Routing snap={snap} /> : null}
      </div>
    </>
  );
}

type StageStatus = "done" | "skipped" | "current" | "waiting" | "upcoming" | "failed";

function stageStatuses(snap: Snapshot, working: boolean): Map<WorkflowState, StageStatus> {
  const live = snap.steps.filter((s) => s.status !== "invalidated");
  const current = snap.run.state === "PAUSED" && snap.run.resumeState ? snap.run.resumeState : snap.run.state;
  const currentIdx = HAPPY_PATH.indexOf(current as WorkflowState);
  const out = new Map<WorkflowState, StageStatus>();
  HAPPY_PATH.forEach((st, i) => {
    const steps = live.filter((s) => s.state === st);
    if (snap.run.state === "COMPLETED" || i < currentIdx) {
      out.set(st, steps.some((s) => s.status === "skipped") && !steps.some((s) => s.status === "completed") ? "skipped" : "done");
    } else if (i === currentIdx) {
      if (snap.run.state === "PAUSED") out.set(st, "failed");
      else if (snap.run.state === "REQUIREMENT_INTERVIEW" && !working) out.set(st, "waiting");
      else if (snap.run.state === "AWAITING_USER_APPROVAL") out.set(st, "waiting");
      else out.set(st, "current");
    } else out.set(st, "upcoming");
  });
  if (snap.run.state === "COMPLETED") out.set("COMPLETED", "done");
  return out;
}

function Progress({ snap, working }: { snap: Snapshot; working: boolean }) {
  const statuses = stageStatuses(snap, working);
  const ended = snap.run.state === "CANCELLED" || snap.run.state === "FAILED";
  return (
    <div>
      {ended ? <p className="mb-4 text-sm text-ink-2">{snap.run.state === "CANCELLED" ? "This session was ended." : "This session failed."} {snap.run.statusReason}</p> : null}
      <ol className="relative">
        {HAPPY_PATH.map((st, i) => {
          const status = statuses.get(st) ?? "upcoming";
          const stage = STAGES[st];
          const step = [...snap.steps].reverse().find((s) => s.state === st && s.status !== "invalidated");
          const last = i === HAPPY_PATH.length - 1;
          return (
            <li key={st} className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 pb-4">
              {!last ? <span className={cx("absolute left-[0.59rem] top-5 bottom-0 w-px", status === "done" || status === "skipped" ? "bg-accent/50" : "bg-rule")} aria-hidden /> : null}
              <StageDot status={status} />
              <div className="min-w-0">
                <p className={cx("text-sm", status === "upcoming" ? "text-ink-3" : "text-ink", status === "current" && "font-medium")}>
                  {stage.label}
                  {!stage.implemented ? <span className="ml-2 text-xs text-ink-3">not in this build</span> : null}
                </p>
                {status === "current" || status === "waiting" || status === "failed" ? (
                  <p className="text-xs text-ink-3">{status === "failed" ? snap.context.pause?.message ?? "Paused" : stage.description}</p>
                ) : null}
                {step?.modelId && (status === "done" || status === "current") ? <p className="truncate text-xs text-ink-3">{step.modelId}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-rule pt-4 text-sm">
        <div>
          <dt className="text-ink-3">Spent on this session</dt>
          <dd className="text-ink">${snap.usage.spentUsd.toFixed(4)}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Model calls</dt>
          <dd className="text-ink">{snap.usage.calls}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Memory used</dt>
          <dd className="text-ink">{snap.context.memoryUsed ? `${snap.context.memoryUsed} item${snap.context.memoryUsed === 1 ? "" : "s"}` : "None"}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Question rounds</dt>
          <dd className="text-ink">{snap.run.interviewRound}</dd>
        </div>
      </dl>
    </div>
  );
}

function StageDot({ status }: { status: StageStatus }) {
  const label = { done: "Done", skipped: "Skipped", current: "In progress", waiting: "Waiting for you", upcoming: "Not started", failed: "Paused" }[status];
  return (
    <span role="img" aria-label={label} className="relative mt-0.5 flex size-5 items-center justify-center">
      <span
        className={cx(
          "size-2.5 rounded-full border",
          status === "done" && "border-accent bg-accent",
          status === "skipped" && "border-ink-3 bg-transparent border-dashed",
          status === "current" && "border-accent bg-accent animate-pulse motion-reduce:animate-none",
          status === "waiting" && "border-accent bg-canvas ring-4 ring-accent/20",
          status === "upcoming" && "border-rule-strong bg-canvas",
          status === "failed" && "border-warn bg-warn",
        )}
      />
    </span>
  );
}

function Requirements({ snap }: { snap: Snapshot }) {
  if (!snap.requirements.length) {
    return <p className="text-sm text-ink-3">Requirements appear here once the interview has enough to write them. Each gets a stable ID so the prompt can be traced back to it.</p>;
  }
  const covered = new Map((snap.prompt?.trace ?? []).map((t) => [t.ref, t.covered]));
  const groups = new Map<string, typeof snap.requirements>();
  for (const r of snap.requirements) groups.set(r.section, [...(groups.get(r.section) ?? []), r]);
  const order = Object.keys(SECTION_LABEL).filter((k) => groups.has(k));
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-ink-3">Version {snap.run.requirementVersion + 1}. Edit an answer in the session to change these; later work is rebuilt.</p>
      {order.map((section) => (
        <section key={section}>
          <h3 className="text-sm font-medium text-ink">{SECTION_LABEL[section]}</h3>
          <ul className="mt-2 flex flex-col gap-2.5">
            {groups.get(section)!.map((r) => (
              <li key={r.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2 text-sm">
                <span className="font-mono text-xs leading-5 text-ink-3">{r.ref}</span>
                <div>
                  <p className="text-ink-2">{r.statement}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={CLASS_TONE[r.classification]}>{r.classification}</Badge>
                    <span className="text-xs text-ink-3">{r.source.replace("_", " ")}</span>
                    {covered.has(r.ref) ? (
                      <span className={cx("text-xs", covered.get(r.ref) ? "text-ok" : "text-danger")}>{covered.get(r.ref) ? "in prompt" : "missing from prompt"}</span>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type Routing = { role?: string; explanation?: string; attempts?: { modelId: string; outcome: string; costUsd?: number; latencyMs?: number }[]; rejected?: { modelId: string; reason: string }[] };

function Routing({ snap }: { snap: Snapshot }) {
  const modelSteps = snap.steps.filter((s) => s.modelId || (s.routing as Routing).attempts?.length);
  if (!modelSteps.length) return <p className="text-sm text-ink-3">Each model call is listed here with why that model was chosen, what it cost, and any fallback.</p>;
  return (
    <ol className="flex flex-col gap-5">
      {modelSteps.map((s) => {
        const r = s.routing as Routing;
        return (
          <li key={s.id} className={cx("text-sm", s.status === "invalidated" && "opacity-50")}>
            <p className="font-medium text-ink">
              {STAGES[s.state as WorkflowState]?.label ?? s.state}
              {s.status === "invalidated" ? <span className="ml-2 text-xs font-normal text-ink-3">out of date</span> : null}
              {s.status === "failed" ? <span className="ml-2 text-xs font-normal text-danger">stopped</span> : null}
            </p>
            {r.explanation ? <p className="mt-0.5 text-ink-3">{r.explanation}</p> : null}
            {r.attempts?.length ? (
              <ul className="mt-1.5 flex flex-col gap-1">
                {r.attempts.map((a, i) => (
                  <li key={`${a.modelId}-${i}`} className="flex flex-wrap gap-x-2 font-mono text-xs">
                    <span className="text-ink-2">{a.modelId}</span>
                    <span className={a.outcome === "ok" ? "text-ok" : "text-warn"}>{a.outcome === "ok" ? "ok" : a.outcome.replaceAll("_", " ")}</span>
                    {a.costUsd !== undefined ? <span className="text-ink-3">${a.costUsd.toFixed(5)}</span> : null}
                    {a.latencyMs !== undefined ? <span className="text-ink-3">{(a.latencyMs / 1000).toFixed(1)}s</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {s.error ? <p className="mt-1 text-xs text-danger">{s.error}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
