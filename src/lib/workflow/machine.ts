/**
 * The OFFSCRIPT workflow state machine. Pure and deterministic: no I/O lives here.
 * The orchestrator (orchestrator.ts) persists every transition with optimistic
 * concurrency, so two tabs or a retried request can never advance a run twice.
 */

export const WORKFLOW_STATES = [
  "INPUT_RECEIVED",
  "INPUT_ANALYSIS",
  "INTENT_ANALYSIS",
  "CONTEXT_RETRIEVAL",
  "RESEARCH",
  "REQUIREMENT_INTERVIEW",
  "REQUIREMENT_REVIEW",
  "AWAITING_USER_APPROVAL",
  "PROMPT_STRATEGY",
  "PROMPT_GENERATION",
  "INDEPENDENT_REVIEW",
  "REVIEW_RECONCILIATION",
  "ANTI_SLOP_REFINEMENT",
  "EXECUTION_TESTING",
  "FINAL_VALIDATION",
  "COMPLETED",
  "PAUSED",
  "FAILED",
  "CANCELLED",
] as const;

export type WorkflowState = (typeof WORKFLOW_STATES)[number];

export const TERMINAL_STATES: ReadonlySet<WorkflowState> = new Set(["COMPLETED", "FAILED", "CANCELLED"]);

/** States that need the person before the run can continue. */
export const WAITING_STATES: ReadonlySet<WorkflowState> = new Set([
  "REQUIREMENT_INTERVIEW",
  "AWAITING_USER_APPROVAL",
  "PAUSED",
]);

export type StageInfo = {
  label: string;
  /** What the stage does, in the user's terms. */
  description: string;
  /**
   * Whether this build performs the stage. Stages that are not implemented yet are
   * recorded as skipped with a reason, never presented as done.
   */
  implemented: boolean;
  /** Where the work happens: a model call, deterministic code, or the person. */
  executor: "model" | "deterministic" | "person" | "none";
};

export const STAGES: Record<WorkflowState, StageInfo> = {
  INPUT_RECEIVED: { label: "Input received", description: "Your request is saved.", implemented: true, executor: "deterministic" },
  INPUT_ANALYSIS: { label: "Reading the input", description: "Classifies the input type, language and size.", implemented: true, executor: "deterministic" },
  INTENT_ANALYSIS: { label: "Understanding intent", description: "Separates what you said from what is inferred.", implemented: true, executor: "model" },
  CONTEXT_RETRIEVAL: { label: "Recalling context", description: "Loads your preferences and saved memory.", implemented: true, executor: "deterministic" },
  RESEARCH: { label: "Research", description: "Verifies facts against official sources.", implemented: false, executor: "none" },
  REQUIREMENT_INTERVIEW: { label: "Questions", description: "Asks only what changes the result.", implemented: true, executor: "model" },
  REQUIREMENT_REVIEW: { label: "Requirements", description: "Writes the requirement document with stable IDs.", implemented: true, executor: "model" },
  AWAITING_USER_APPROVAL: { label: "Your approval", description: "Nothing major proceeds without your decision.", implemented: true, executor: "person" },
  PROMPT_STRATEGY: { label: "Strategy", description: "Picks the smallest set of techniques that works.", implemented: true, executor: "model" },
  PROMPT_GENERATION: { label: "Writing the prompt", description: "Drafts the master prompt against the requirements.", implemented: true, executor: "model" },
  INDEPENDENT_REVIEW: { label: "Independent review", description: "Three reviewers on separate model families.", implemented: false, executor: "none" },
  REVIEW_RECONCILIATION: { label: "Reconciliation", description: "Resolves reviewer disagreements.", implemented: false, executor: "none" },
  ANTI_SLOP_REFINEMENT: { label: "Editorial pass", description: "Removes filler and generic language.", implemented: false, executor: "none" },
  EXECUTION_TESTING: { label: "Execution test", description: "Runs the prompt against sample inputs.", implemented: false, executor: "none" },
  FINAL_VALIDATION: { label: "Release checks", description: "Deterministic release gates on the draft.", implemented: true, executor: "deterministic" },
  COMPLETED: { label: "Done", description: "The prompt is ready.", implemented: true, executor: "none" },
  PAUSED: { label: "Paused", description: "Waiting on budget, a model, or you.", implemented: true, executor: "none" },
  FAILED: { label: "Failed", description: "Stopped on an error.", implemented: true, executor: "none" },
  CANCELLED: { label: "Cancelled", description: "Stopped by you.", implemented: true, executor: "none" },
};

/** The forward path, in order. Used for progress display: real stages, no percentages. */
export const HAPPY_PATH: WorkflowState[] = [
  "INPUT_RECEIVED",
  "INPUT_ANALYSIS",
  "INTENT_ANALYSIS",
  "CONTEXT_RETRIEVAL",
  "RESEARCH",
  "REQUIREMENT_INTERVIEW",
  "REQUIREMENT_REVIEW",
  "AWAITING_USER_APPROVAL",
  "PROMPT_STRATEGY",
  "PROMPT_GENERATION",
  "INDEPENDENT_REVIEW",
  "REVIEW_RECONCILIATION",
  "ANTI_SLOP_REFINEMENT",
  "EXECUTION_TESTING",
  "FINAL_VALIDATION",
  "COMPLETED",
];

export type WorkflowEvent =
  | { type: "STEP_DONE" }
  | { type: "STEP_SKIPPED"; reason: string }
  | { type: "QUESTIONS_ASKED" }
  | { type: "ANSWERS_SUBMITTED" }
  | { type: "INTERVIEW_SUFFICIENT" }
  | { type: "APPROVED" }
  | { type: "REJECTED"; note: string }
  | { type: "REQUIREMENT_EDITED" }
  | { type: "PAUSE"; reason: string }
  | { type: "RESUME" }
  | { type: "FAIL"; reason: string }
  | { type: "CANCEL" };

export type MachineSnapshot = {
  state: WorkflowState;
  resumeState: WorkflowState | null;
  interviewRound: number;
  requirementVersion: number;
};

export type TransitionResult =
  | { ok: true; next: MachineSnapshot; invalidateFrom?: WorkflowState }
  | { ok: false; error: string };

const LINEAR_NEXT: Partial<Record<WorkflowState, WorkflowState>> = {
  INPUT_RECEIVED: "INPUT_ANALYSIS",
  INPUT_ANALYSIS: "INTENT_ANALYSIS",
  INTENT_ANALYSIS: "CONTEXT_RETRIEVAL",
  CONTEXT_RETRIEVAL: "RESEARCH",
  RESEARCH: "REQUIREMENT_INTERVIEW",
  REQUIREMENT_REVIEW: "AWAITING_USER_APPROVAL",
  PROMPT_STRATEGY: "PROMPT_GENERATION",
  PROMPT_GENERATION: "INDEPENDENT_REVIEW",
  INDEPENDENT_REVIEW: "REVIEW_RECONCILIATION",
  REVIEW_RECONCILIATION: "ANTI_SLOP_REFINEMENT",
  ANTI_SLOP_REFINEMENT: "EXECUTION_TESTING",
  EXECUTION_TESTING: "FINAL_VALIDATION",
  FINAL_VALIDATION: "COMPLETED",
};

export function isTerminal(state: WorkflowState): boolean {
  return TERMINAL_STATES.has(state);
}

export function transition(
  snap: MachineSnapshot,
  event: WorkflowEvent,
  limits: { maxInterviewRounds: number },
): TransitionResult {
  const { state } = snap;
  const to = (next: Partial<MachineSnapshot>, invalidateFrom?: WorkflowState): TransitionResult => ({
    ok: true,
    next: { ...snap, ...next },
    ...(invalidateFrom ? { invalidateFrom } : {}),
  });

  if (event.type === "CANCEL") {
    return isTerminal(state) ? { ok: false, error: `Run is already ${state.toLowerCase()}.` } : to({ state: "CANCELLED", resumeState: null });
  }
  if (isTerminal(state)) return { ok: false, error: `Run is ${state.toLowerCase()} and cannot change.` };

  switch (event.type) {
    case "FAIL":
      return to({ state: "FAILED", resumeState: null });
    case "PAUSE":
      if (state === "PAUSED") return { ok: false, error: "Run is already paused." };
      return to({ state: "PAUSED", resumeState: state });
    case "RESUME":
      if (state !== "PAUSED" || !snap.resumeState) return { ok: false, error: "Run is not paused." };
      return to({ state: snap.resumeState, resumeState: null });
    case "STEP_DONE":
    case "STEP_SKIPPED": {
      const next = LINEAR_NEXT[state];
      if (!next) return { ok: false, error: `${state} does not complete automatically.` };
      return to({ state: next });
    }
    case "QUESTIONS_ASKED":
      if (state !== "REQUIREMENT_INTERVIEW") return { ok: false, error: "Questions can only be asked during the interview." };
      return to({ interviewRound: snap.interviewRound + 1 });
    case "ANSWERS_SUBMITTED":
      // Stay in the interview; the next advance decides whether more questions are needed.
      if (state !== "REQUIREMENT_INTERVIEW") return { ok: false, error: "No questions are waiting for answers." };
      if (snap.interviewRound >= limits.maxInterviewRounds) return to({ state: "REQUIREMENT_REVIEW" });
      return to({});
    case "INTERVIEW_SUFFICIENT":
      if (state !== "REQUIREMENT_INTERVIEW") return { ok: false, error: "Not in the interview." };
      return to({ state: "REQUIREMENT_REVIEW" });
    case "APPROVED":
      if (state !== "AWAITING_USER_APPROVAL") return { ok: false, error: "Nothing is awaiting approval." };
      return to({ state: "PROMPT_STRATEGY" });
    case "REJECTED":
      // A rejection sends the person back to the interview with their note as new input.
      if (state !== "AWAITING_USER_APPROVAL") return { ok: false, error: "Nothing is awaiting approval." };
      return to({ state: "REQUIREMENT_INTERVIEW" }, "REQUIREMENT_REVIEW");
    case "REQUIREMENT_EDITED": {
      // Editing an answer invalidates everything built on the old requirements.
      const order = HAPPY_PATH.indexOf(state === "PAUSED" && snap.resumeState ? snap.resumeState : state);
      if (order < HAPPY_PATH.indexOf("REQUIREMENT_INTERVIEW")) {
        return { ok: false, error: "Requirements have not been gathered yet." };
      }
      return to(
        { state: "REQUIREMENT_INTERVIEW", resumeState: null, requirementVersion: snap.requirementVersion + 1 },
        "REQUIREMENT_REVIEW",
      );
    }
  }
}

/** States that come at or after `from` on the forward path, for invalidation. */
export function downstreamOf(from: WorkflowState): WorkflowState[] {
  const i = HAPPY_PATH.indexOf(from);
  return i < 0 ? [] : HAPPY_PATH.slice(i);
}
