"use client";
import { Badge, cx } from "@/components/ui";
import { describeKind, type InputKind } from "@/lib/agents/input-analysis";
import { STAGES } from "@/lib/workflow/machine";
import type { PanelTab } from "./context-panel";
import { DecisionCard } from "./decision-card";
import { Manuscript, StreamingManuscript } from "./manuscript";
import { QuestionRound } from "./question-round";
import type { Snapshot, StreamState } from "./studio";

type Props = {
  snap: Snapshot;
  stream: StreamState;
  working: boolean;
  onChanged: () => Promise<void>;
  openPanel: (tab: PanelTab) => void;
};

/** The session as a document: what you asked, what was understood, what was decided, what was written. */
export function Timeline({ snap, stream, working, onChanged, openPanel }: Props) {
  const lastPromptMessage = [...snap.messages].reverse().find((m) => m.kind === "prompt");

  return (
    <div className="flex flex-col gap-10">
      {snap.messages.map((m) => {
        switch (m.kind) {
          case "input":
            return <UserInput key={m.id} text={m.content} analysis={snap.context.inputAnalysis} />;
          case "analysis":
            return <Understanding key={m.id} objective={m.content} payload={m.payload} />;
          case "questions": {
            const roundNo = Number(m.payload.round);
            const round = snap.context.rounds.find((r) => r.round === roundNo);
            if (!round) return null;
            return (
              <QuestionRound
                key={m.id}
                runId={snap.run.id}
                round={round}
                current={round.requirementVersion === snap.run.requirementVersion}
                editable={snap.run.isOwner && !working && snap.run.state !== "CANCELLED"}
                runState={snap.run.state}
                onChanged={onChanged}
              />
            );
          }
          case "requirements": {
            const version = Number(m.payload.version);
            const decision = snap.decisions.find((d) => d.kind === "requirements_baseline" && d.requirement_version === version && d.status !== "superseded");
            return (
              <section key={m.id} className="animate-settle">
                <p className="text-sm text-ink-3">Requirements, version {version + 1}</p>
                <p className="mt-1.5 text-[1.02rem] leading-7 text-ink">{m.content}</p>
                <button onClick={() => openPanel("requirements")} className="mt-2 text-sm font-medium text-accent hover:underline">
                  Read all {String(m.payload.count)} requirements
                </button>
                {decision ? (
                  <div className="mt-5">
                    <DecisionCard runId={snap.run.id} decision={decision} canAct={snap.run.isOwner && !working} onChanged={onChanged} />
                  </div>
                ) : null}
              </section>
            );
          }
          case "notice":
          case "error":
            return <EventLine key={m.id} text={m.content} tone={m.kind === "error" ? "danger" : "neutral"} />;
          case "prompt":
            return m.id === lastPromptMessage?.id && snap.prompt ? <Manuscript key={m.id} snap={snap} prompt={snap.prompt} /> : null;
          default:
            return null;
        }
      })}

      {stream.active || (stream.text && !snap.prompt) ? <StreamingManuscript stream={stream} title={snap.context.title} /> : null}

      {working && !stream.active ? <WorkingLine state={snap.run.state} /> : null}
    </div>
  );
}

function UserInput({ text, analysis }: { text: string; analysis: Snapshot["context"]["inputAnalysis"] }) {
  return (
    <section>
      <p className="text-sm text-ink-3">You</p>
      <div className="mt-1.5 whitespace-pre-wrap break-words text-[1.02rem] leading-7 text-ink">{text}</div>
      {analysis ? (
        <p className="mt-2 text-xs text-ink-3">
          Read as {describeKind(analysis.kind as InputKind)}
          {analysis.language !== "en" ? `, ${languageName(analysis.language)}` : ""}, {analysis.words} word{analysis.words === 1 ? "" : "s"}
        </p>
      ) : null}
    </section>
  );
}

function languageName(code: string) {
  return code === "ta" ? "Tamil" : code === "tanglish" ? "Tanglish" : code === "mixed" ? "Tamil and English" : "English";
}

function Understanding({ objective, payload }: { objective: string; payload: Record<string, unknown> }) {
  const stated = (payload.statedFacts as string[] | undefined) ?? [];
  const inferred = (payload.inferences as { statement: string; basis: string }[] | undefined) ?? [];
  const conflicts = (payload.conflicts as string[] | undefined) ?? [];
  return (
    <section className="animate-settle">
      <p className="text-sm text-ink-3">What I understood</p>
      <p className="mt-1.5 font-display text-[1.45rem] leading-8 text-ink">{objective}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {payload.domain ? <Badge>{String(payload.domain)}</Badge> : null}
        {payload.targetPlatform ? <Badge tone="accent">For {String(payload.targetPlatform)}</Badge> : null}
      </div>
      {stated.length || inferred.length ? (
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium text-ink">You said</h3>
            {stated.length ? (
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-2">
                {stated.map((s) => (
                  <li key={s} className="border-l-2 border-ink-3/40 pl-3">
                    {s}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-3">Nothing specific yet.</p>
            )}
          </div>
          <div>
            <h3 className="text-sm font-medium text-ink">I'm inferring</h3>
            {inferred.length ? (
              <ul className="mt-2 flex flex-col gap-2 text-sm text-ink-2">
                {inferred.map((s) => (
                  <li key={s.statement} className="border-l-2 border-dashed border-accent/60 pl-3">
                    {s.statement}
                    <span className="block text-xs text-ink-3">Because: {s.basis}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-3">Nothing beyond what you said.</p>
            )}
          </div>
        </div>
      ) : null}
      {conflicts.length ? (
        <div className="mt-5 rounded-[var(--radius-md)] border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
          <p className="font-medium text-ink">These pull in different directions</p>
          <ul className="mt-1 list-disc pl-5 text-ink-2">
            {conflicts.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function EventLine({ text, tone }: { text: string; tone: "neutral" | "danger" }) {
  return (
    <p className={cx("border-l-2 pl-3 text-sm leading-6", tone === "danger" ? "border-danger text-danger" : "border-rule-strong text-ink-3")}>{text}</p>
  );
}

function WorkingLine({ state }: { state: Snapshot["run"]["state"] }) {
  const stage = STAGES[state];
  return (
    <div className="flex items-start gap-3" role="status" aria-live="polite">
      <span className="relative mt-2 flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-accent" />
      </span>
      <div>
        <p className="text-sm font-medium text-ink">{stage.label}</p>
        <p className="text-sm text-ink-3">{stage.description}</p>
      </div>
    </div>
  );
}
