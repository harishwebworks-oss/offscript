"use client";
import { useState } from "react";
import { LocalTime } from "@/components/local-time";
import { Badge, Button, Notice, TextArea } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { DecisionRow } from "@/lib/db/rows";

/** An approval gate. Nothing proceeds until the person chooses; silence is not consent. */
export function DecisionCard({ runId, decision, canAct, onChanged }: { runId: string; decision: DecisionRow; canAct: boolean; onChanged: () => Promise<void> }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(verdict: "approved" | "rejected") {
    setPending(verdict);
    setError(null);
    try {
      await api(`/api/runs/${runId}/decisions`, { body: { decisionId: decision.id, verdict, note } });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record your decision.");
    } finally {
      setPending(null);
    }
  }

  if (decision.status !== "pending") {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-2">
        <Badge tone={decision.status === "approved" ? "ok" : "warn"}>{decision.status === "approved" ? "Approved" : "Changes requested"}</Badge>
        {decision.title}
        {decision.resolved_at ? <span className="text-ink-3"><LocalTime iso={decision.resolved_at} /></span> : null}
      </p>
    );
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-accent/40 bg-surface shadow-[var(--shadow-pop)]">
      <div className="border-b border-rule px-5 py-4">
        <p className="text-sm text-accent">Needs your decision</p>
        <h3 className="mt-0.5 font-display text-xl text-ink">{decision.title}</h3>
        <p className="mt-2 text-ink-2">{decision.proposal}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-4 px-5 py-4 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="font-medium text-ink">Why</dt>
          <dd className="mt-0.5 text-ink-2">{decision.reason}</dd>
        </div>
        {decision.advantages.length ? (
          <div>
            <dt className="font-medium text-ink">In favour</dt>
            <dd className="mt-0.5 text-ink-2">
              <ul className="list-disc pl-4">
                {decision.advantages.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
        {decision.disadvantages.length ? (
          <div>
            <dt className="font-medium text-ink">Watch out for</dt>
            <dd className="mt-0.5 text-ink-2">
              <ul className="list-disc pl-4">
                {decision.disadvantages.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
        {decision.alternatives.length ? (
          <div>
            <dt className="font-medium text-ink">Alternatives</dt>
            <dd className="mt-0.5 text-ink-2">{decision.alternatives.join(". ")}.</dd>
          </div>
        ) : null}
        <div>
          <dt className="font-medium text-ink">Cost</dt>
          <dd className="mt-0.5 text-ink-2">{decision.cost_implication}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-medium text-ink">Recommendation</dt>
          <dd className="mt-0.5 text-ink-2">{decision.recommendation}</dd>
        </div>
      </dl>
      {canAct ? (
        <div className="border-t border-rule px-5 py-4">
          {error ? (
            <div className="mb-3">
              <Notice tone="danger">{error}</Notice>
            </div>
          ) : null}
          {rejecting ? (
            <div className="flex flex-col gap-3">
              <label htmlFor={`reject-${decision.id}`} className="text-sm font-medium text-ink">
                What should change?
              </label>
              <TextArea id={`reject-${decision.id}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => decide("rejected")} pending={pending === "rejected"} disabled={!note.trim()}>
                  Send back with note
                </Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => decide("approved")} pending={pending === "approved"}>
                Approve requirements
              </Button>
              <Button onClick={() => setRejecting(true)}>Request changes</Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
