"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, cx, Icon, Notice } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { isTerminal, STAGES, type WorkflowState } from "@/lib/workflow/machine";
import type { RunSnapshot } from "@/lib/workflow/snapshot";
import { ContextPanel, type PanelTab } from "./context-panel";
import { Timeline } from "./timeline";

export type Snapshot = NonNullable<RunSnapshot>;
export type StreamState = { text: string; modelId: string | null; active: boolean };

const AUTO_STATES: ReadonlySet<WorkflowState> = new Set([
  "INPUT_RECEIVED",
  "INPUT_ANALYSIS",
  "INTENT_ANALYSIS",
  "CONTEXT_RETRIEVAL",
  "RESEARCH",
  "REQUIREMENT_REVIEW",
  "PROMPT_STRATEGY",
  "PROMPT_GENERATION",
  "INDEPENDENT_REVIEW",
  "REVIEW_RECONCILIATION",
  "ANTI_SLOP_REFINEMENT",
  "EXECUTION_TESTING",
  "FINAL_VALIDATION",
]);

function needsDriving(s: Snapshot): boolean {
  if (!s.run.isOwner || s.run.busy) return false;
  if (AUTO_STATES.has(s.run.state)) return true;
  // The interview generates its next round automatically once answers are in.
  if (s.run.state === "REQUIREMENT_INTERVIEW") {
    return !s.context.rounds.some((r) => r.requirementVersion === s.run.requirementVersion && r.answers === null && r.questions.length > 0);
  }
  return false;
}

export function Studio({ conversationId, initial }: { conversationId: string; initial: Snapshot }) {
  const router = useRouter();
  const [snap, setSnap] = useState<Snapshot>(initial);
  const [driving, setDriving] = useState(false);
  const [stream, setStream] = useState<StreamState>({ text: "", modelId: null, active: false });
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelTab>("progress");
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobileView, setMobileView] = useState<"session" | "details">("session");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const drivingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const runId = snap.run.id;

  const refresh = useCallback(async () => {
    try {
      const next = await api<Snapshot>(`/api/sessions/${conversationId}`);
      setSnap(next);
      return next;
    } catch {
      return null;
    }
  }, [conversationId]);

  const generate = useCallback(
    async (signal: AbortSignal): Promise<boolean> => {
      setStream({ text: "", modelId: null, active: true });
      let res: Response;
      try {
        res = await fetch(`/api/runs/${runId}/generate`, { method: "POST", signal });
      } catch (err) {
        setStream((s) => ({ ...s, active: false }));
        if (!(err instanceof DOMException && err.name === "AbortError")) setError("Lost the connection while writing. Retry when you're back online.");
        return false;
      }
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not start writing the prompt.");
        setStream((s) => ({ ...s, active: false }));
        return false;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let ok = false;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line) as { t: string; v?: string; id?: string; message?: string };
            if (ev.t === "delta") setStream((s) => ({ ...s, text: s.text + (ev.v ?? "") }));
            else if (ev.t === "model") setStream((s) => ({ ...s, modelId: ev.id ?? null, text: "" }));
            else if (ev.t === "done") ok = true;
            else if (ev.t === "error") setError(ev.message ?? "Writing stopped.");
          }
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) setError("The stream was interrupted.");
      }
      setStream((s) => ({ ...s, active: false }));
      return ok;
    },
    [runId],
  );

  const drive = useCallback(async () => {
    if (drivingRef.current) return;
    drivingRef.current = true;
    setDriving(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const poll = window.setInterval(() => void refresh(), 1500);
    try {
      for (let i = 0; i < 4; i++) {
        const r = await api<{ state: WorkflowState; needs: string }>(`/api/runs/${runId}/advance`, { body: {}, signal: controller.signal });
        if (r.needs !== "stream") break;
        await refresh();
        const ok = await generate(controller.signal);
        if (!ok) break;
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof ApiError ? err.message : "Something went wrong.");
      }
    } finally {
      window.clearInterval(poll);
      abortRef.current = null;
      drivingRef.current = false;
      setDriving(false);
      const latest = await refresh();
      if (latest?.prompt) setStream({ text: "", modelId: null, active: false });
      router.refresh();
    }
  }, [generate, refresh, router, runId]);

  // Pick up where the session left off: on open, after answers, after approval.
  useEffect(() => {
    if (!driving && !error && needsDriving(snap)) void drive();
  }, [snap, driving, error, drive]);

  // Another tab is working on this session: follow along until it finishes.
  useEffect(() => {
    if (!snap.run.busy || driving) return;
    const t = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(t);
  }, [snap.run.busy, driving, refresh]);

  // Follow new activity, but open finished sessions at the top.
  const seenMessages = useRef(initial.messages.length);
  useEffect(() => {
    if (snap.messages.length > seenMessages.current || (driving && stream.active)) {
      bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
    seenMessages.current = snap.messages.length;
  }, [snap.messages.length, driving, stream.active]);

  const stop = () => abortRef.current?.abort();

  async function controlRun(action: "cancel" | "resume") {
    setError(null);
    try {
      await api(`/api/runs/${runId}/control`, { body: { action } });
      setConfirmCancel(false);
      await refresh();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the session.");
    }
  }

  const after = useCallback(async () => {
    setError(null);
    await refresh();
    router.refresh();
  }, [refresh, router]);

  const state = snap.run.state;
  const working = driving || snap.run.busy;
  const stageState = state === "PAUSED" && snap.run.resumeState ? snap.run.resumeState : state;

  const openPanel = (tab: PanelTab) => {
    setPanel(tab);
    setPanelOpen(true);
    setMobileView("details");
  };

  return (
    <div className="flex h-full">
      <section className={cx("flex min-w-0 flex-1 flex-col", mobileView === "details" && "hidden lg:flex")} aria-label="Session">
        <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-rule px-4 sm:px-6 lg:pl-14 xl:pl-6">
          <div className="min-w-0 flex-1 py-2">
            <h1 className="truncate font-display text-[1.3rem] leading-7 text-ink">{snap.context.title ?? snap.conversation.title}</h1>
            <p className="truncate text-sm text-ink-3" aria-live="polite">
              {statusLine(snap, working)}
            </p>
          </div>
          {working ? (
            <Button size="sm" variant="secondary" onClick={stop} disabled={!driving}>
              Stop
            </Button>
          ) : null}
          {!isTerminal(state) && snap.run.isOwner && !working ? (
            confirmCancel ? (
              <span className="flex items-center gap-2 text-sm">
                <span className="hidden sm:inline text-ink-2">End this session?</span>
                <Button size="sm" variant="danger" onClick={() => controlRun("cancel")}>
                  End session
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>
                  Keep
                </Button>
              </span>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
                End session
              </Button>
            )
          ) : null}
          <button
            onClick={() => setPanelOpen((o) => !o)}
            className="hidden lg:inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 hover:bg-sunken hover:text-ink"
            aria-label={panelOpen ? "Hide details panel" : "Show details panel"}
            aria-pressed={panelOpen}
          >
            <Icon.panelRight className="size-[18px]" />
          </button>
        </header>

        <div className="lg:hidden flex shrink-0 border-b border-rule" role="tablist" aria-label="View">
          {(["session", "details"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={mobileView === v}
              onClick={() => setMobileView(v)}
              className={cx("h-10 flex-1 text-sm capitalize", mobileView === v ? "text-ink font-medium shadow-[inset_0_-2px_0_var(--c-accent)]" : "text-ink-3")}
            >
              {v === "session" ? "Session" : `Details${snap.requirements.length ? ` (${snap.requirements.length})` : ""}`}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[46rem] px-4 py-8 sm:px-8">
            <Timeline snap={snap} stream={stream} working={working} onChanged={after} openPanel={openPanel} />

            {state === "PAUSED" && snap.run.isOwner ? (
              <div className="mt-8">
                <Notice
                  tone="warn"
                  title={`Paused at ${STAGES[stageState].label.toLowerCase()}`}
                  action={
                    <Button size="sm" variant="primary" onClick={() => controlRun("resume")}>
                      Resume
                    </Button>
                  }
                >
                  {snap.context.pause?.message ?? snap.run.statusReason ?? "Waiting to continue."}
                  {pauseAdvice(snap.context.pause?.kind)}
                </Notice>
              </div>
            ) : null}

            {error ? (
              <div className="mt-8">
                <Notice
                  tone="danger"
                  action={
                    needsDriving(snap) ? (
                      <Button size="sm" onClick={() => void drive()}>
                        Retry
                      </Button>
                    ) : null
                  }
                >
                  {error}
                </Notice>
              </div>
            ) : null}
            <div ref={bottomRef} className="h-4" />
          </div>
        </div>
      </section>

      <aside
        className={cx(
          "min-w-0 shrink-0 border-l border-rule bg-canvas lg:w-[23rem] xl:w-[25rem]",
          panelOpen ? "lg:flex" : "lg:hidden",
          mobileView === "details" ? "flex w-full" : "hidden",
          "flex-col",
        )}
        aria-label="Session details"
      >
        <ContextPanel snap={snap} tab={panel} setTab={setPanel} working={working} />
      </aside>
    </div>
  );
}

function statusLine(s: Snapshot, working: boolean): string {
  const st = s.run.state;
  if (working) return `${STAGES[st].label}…`;
  switch (st) {
    case "REQUIREMENT_INTERVIEW":
      return "Waiting for your answers";
    case "AWAITING_USER_APPROVAL":
      return "Waiting for your approval";
    case "COMPLETED":
      return s.prompt ? `Draft v${s.prompt.version} ready` : "Done";
    case "PAUSED":
      return "Paused";
    case "CANCELLED":
      return "Ended";
    case "FAILED":
      return "Failed";
    default:
      return STAGES[st].label;
  }
}

function pauseAdvice(kind: string | undefined) {
  if (kind === "budget") return " The workspace owner can raise the monthly limit in Settings, or you can wait for next month's allowance.";
  if (kind === "no_model") return " The owner can enable another model or accept a provider's data terms in Settings.";
  if (kind === "auth") return " The owner needs to check AI_GATEWAY_API_KEY.";
  if (kind === "quota") return " The AI Gateway credit balance is empty. Free credits renew monthly.";
  return null;
}
