"use client";
import { useState } from "react";
import { Button, cx, Notice, TextArea } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Answer, Round } from "@/lib/workflow/context";
import type { WorkflowState } from "@/lib/workflow/machine";

type Draft = Record<string, { choice: string | null; text: string; skipped: boolean; delegated: boolean }>;

function toDraft(round: Round): Draft {
  return Object.fromEntries(
    round.questions.map((q) => {
      const a = round.answers?.[q.id];
      const match = a && q.options.find((o) => o.label === a.value);
      return [q.id, { choice: match ? match.label : null, text: a && !match ? a.value : "", skipped: a?.skipped ?? false, delegated: a?.delegated ?? false }];
    }),
  );
}

function describeAnswer(a: Answer | undefined, fallback: string) {
  if (!a) return "Not answered";
  if (a.skipped) return fallback ? `Skipped. Assuming: ${fallback}` : "Skipped";
  if (a.delegated) return fallback ? `Left to OFFSCRIPT. Default: ${fallback}` : "Left to OFFSCRIPT";
  return a.value;
}

export function QuestionRound({
  runId,
  round,
  current,
  editable,
  runState,
  onChanged,
}: {
  runId: string;
  round: Round;
  current: boolean;
  editable: boolean;
  runState: WorkflowState;
  onChanged: () => Promise<void>;
}) {
  const answered = round.answers !== null;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(round));
  const [note, setNote] = useState(round.note);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = (!answered && current) || editing;
  const reopening = editing && runState !== "REQUIREMENT_INTERVIEW";

  const update = (id: string, patch: Partial<Draft[string]>) => setDraft((d) => ({ ...d, [id]: { ...d[id]!, ...patch } }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const answers: Record<string, Answer> = {};
    for (const q of round.questions) {
      const d = draft[q.id]!;
      answers[q.id] = { value: d.skipped || d.delegated ? "" : (d.text.trim() || d.choice || ""), skipped: d.skipped, delegated: d.delegated };
    }
    try {
      await api(`/api/runs/${runId}/answers`, { body: { round: round.round, answers, note } });
      setEditing(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send answers.");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <section className={cx("animate-settle", !current && "opacity-70")}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm text-ink-3">
            Questions, round {round.round}
            {!current ? ", earlier version" : ""}
          </p>
          {answered && editable && current ? (
            <button onClick={() => setEditing(true)} className="text-sm font-medium text-accent hover:underline">
              Edit answers
            </button>
          ) : null}
        </div>
        <dl className="mt-3 flex flex-col gap-4 text-[0.9375rem]">
          {round.questions.map((q) => (
            <div key={q.id}>
              <dt className="text-ink">{q.question}</dt>
              <dd className="mt-1 border-l-2 border-accent/50 pl-3 text-ink-2 whitespace-pre-wrap">{describeAnswer(round.answers?.[q.id], q.defaultIfSkipped)}</dd>
            </div>
          ))}
          {round.note ? (
            <div>
              <dt className="text-ink">Also</dt>
              <dd className="mt-1 border-l-2 border-accent/50 pl-3 text-ink-2 whitespace-pre-wrap">{round.note}</dd>
            </div>
          ) : null}
        </dl>
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="animate-settle">
      <p className="text-sm text-ink-3">Questions, round {round.round}</p>
      {round.rationale ? <p className="mt-1.5 text-ink-2">{round.rationale}</p> : null}
      {reopening ? (
        <div className="mt-4">
          <Notice tone="warn">Changing these answers re-opens the requirements. Anything written from the old answers is marked out of date.</Notice>
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-8">
        {round.questions.map((q, qi) => {
          const d = draft[q.id]!;
          const set = d.skipped || d.delegated;
          return (
            <fieldset key={q.id} className="flex flex-col gap-3">
              <legend className="text-[1.02rem] leading-7 text-ink">
                <span className="mr-2 font-display text-accent">{qi + 1}</span>
                {q.question}
                {q.optional ? <span className="ml-2 text-sm text-ink-3">Optional</span> : null}
              </legend>
              <p className="-mt-1 text-sm text-ink-3">{q.why}</p>

              {!set && q.options.length ? (
                <div className="flex flex-col gap-1.5" role="radiogroup">
                  {q.options.map((o) => {
                    const selected = d.choice === o.label && !d.text;
                    return (
                      <label
                        key={o.label}
                        className={cx(
                          "flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 transition-colors",
                          selected ? "border-accent bg-accent-soft" : "border-rule hover:border-rule-strong hover:bg-sunken",
                        )}
                      >
                        <input
                          type="radio"
                          name={`${round.round}-${q.id}`}
                          className="mt-1 accent-[var(--c-accent)]"
                          checked={selected}
                          onChange={() => update(q.id, { choice: o.label, text: "" })}
                        />
                        <span className="flex flex-col">
                          <span className="text-sm font-medium text-ink">{o.label}</span>
                          {o.detail ? <span className="text-sm text-ink-2">{o.detail}</span> : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}

              {!set ? (
                <TextArea
                  aria-label={q.options.length ? `${q.question} (your own answer)` : q.question}
                  rows={q.options.length ? 2 : 3}
                  value={d.text}
                  onChange={(e) => update(q.id, { text: e.target.value, choice: e.target.value ? null : d.choice })}
                  placeholder={q.options.length ? "Or answer in your own words" : "Your answer"}
                />
              ) : (
                <p className="rounded-[var(--radius-md)] bg-sunken px-3.5 py-2.5 text-sm text-ink-2">
                  {d.skipped ? "Skipping." : "OFFSCRIPT will decide."}
                  {q.defaultIfSkipped ? ` Default: ${q.defaultIfSkipped}` : ""}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {q.optional ? (
                  <Button type="button" size="sm" variant="ghost" aria-pressed={d.skipped} onClick={() => update(q.id, { skipped: !d.skipped, delegated: false })}>
                    {d.skipped ? "Answer instead" : "Skip"}
                  </Button>
                ) : null}
                <Button type="button" size="sm" variant="ghost" aria-pressed={d.delegated} onClick={() => update(q.id, { delegated: !d.delegated, skipped: false })}>
                  {d.delegated ? "Answer instead" : "You decide"}
                </Button>
              </div>
            </fieldset>
          );
        })}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`note-${round.round}`} className="text-sm text-ink-2">
            Anything else to add? <span className="text-ink-3">Optional</span>
          </label>
          <TextArea id={`note-${round.round}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
      <div className="mt-6 flex gap-2">
        <Button type="submit" variant="primary" pending={pending}>
          {editing ? "Save answers" : "Send answers"}
        </Button>
        {editing ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setEditing(false);
              setDraft(toDraft(round));
              setNote(round.note);
            }}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
