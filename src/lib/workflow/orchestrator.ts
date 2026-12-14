import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, Output } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { analyzeInput } from "@/lib/agents/input-analysis";
import {
  GENERATION_INSTRUCTIONS,
  INTENT_INSTRUCTIONS,
  INTERVIEW_INSTRUCTIONS,
  REQUIREMENTS_INSTRUCTIONS,
  STRATEGY_INSTRUCTIONS,
  TRACE_INSTRUCTIONS,
  untrusted,
} from "@/lib/agents/instructions";
import { runReleaseGates } from "@/lib/agents/release-gates";
import { intentSchema, interviewSchema, requirementsSchema, strategySchema, traceSchema } from "@/lib/agents/schemas";
import { budgetRow, decisionRow, requirementRow, runRow, stepRow, type BudgetRow, type RequirementRow, type RunRow } from "@/lib/db/rows";
import { PauseError, runModelTask, StepError, type ExecContext, type RoutingRecord } from "@/lib/models/execute";
import { interviewTranscript, parseContext, type Answer, type RunContext } from "./context";
import { downstreamOf, isTerminal, STAGES, transition, type WorkflowEvent, type WorkflowState } from "./machine";

const LEASE_MS = 150_000;
const MAX_STEPS_PER_ADVANCE = 24;

export class ConflictError extends Error {
  constructor(message = "This session changed in another tab. Reload to continue.") {
    super(message);
    this.name = "ConflictError";
  }
}

export type Session = { db: SupabaseClient; userId: string };

// ---------------------------------------------------------------------------
// Persistence primitives
// ---------------------------------------------------------------------------

export async function loadRun(db: SupabaseClient, runId: string): Promise<RunRow> {
  const { data, error } = await db.from("workflow_runs").select("*").eq("id", runId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Session not found.");
  return runRow.parse(data);
}

async function loadBudget(db: SupabaseClient, workspaceId: string): Promise<BudgetRow> {
  const { data, error } = await db.from("budget_policies").select("*").eq("workspace_id", workspaceId).single();
  if (error) throw new Error(`Budget policy unavailable: ${error.message}`);
  return budgetRow.parse(data);
}

async function loadConfidential(db: SupabaseClient, workspaceId: string): Promise<boolean> {
  const { data } = await db.from("workspaces").select("confidential").eq("id", workspaceId).single();
  return data?.confidential !== false;
}

/** Compare-and-swap update: fails if anyone else changed the run since we read it. */
async function casUpdate(db: SupabaseClient, run: RunRow, patch: Record<string, unknown>): Promise<RunRow> {
  const { data, error } = await db
    .from("workflow_runs")
    .update({ ...patch, version: run.version + 1 })
    .eq("id", run.id)
    .eq("version", run.version)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ConflictError();
  return runRow.parse(data);
}

export async function acquireLease(db: SupabaseClient, run: RunRow): Promise<RunRow> {
  if (run.lease_until && Date.parse(run.lease_until) > Date.now()) {
    throw new ConflictError("This session is already being processed. It will update when that finishes.");
  }
  return casUpdate(db, run, { lease_until: new Date(Date.now() + LEASE_MS).toISOString() });
}

export async function releaseLease(db: SupabaseClient, run: RunRow): Promise<RunRow> {
  return casUpdate(db, run, { lease_until: null });
}

async function applyEvent(
  ctx: { db: SupabaseClient; budget: BudgetRow },
  run: RunRow,
  event: WorkflowEvent,
  extra: { context?: RunContext; status_reason?: string | null } = {},
): Promise<RunRow> {
  const result = transition(
    { state: run.state, resumeState: run.resume_state, interviewRound: run.interview_round, requirementVersion: run.requirement_version },
    event,
    { maxInterviewRounds: ctx.budget.max_interview_rounds },
  );
  if (!result.ok) throw new Error(result.error);
  const n = result.next;
  if (result.invalidateFrom) await invalidateFrom(ctx.db, run, result.invalidateFrom);
  return casUpdate(ctx.db, run, {
    state: n.state,
    resume_state: n.resumeState,
    interview_round: n.interviewRound,
    requirement_version: n.requirementVersion,
    ...(extra.context ? { context: extra.context } : {}),
    ...(extra.status_reason !== undefined ? { status_reason: extra.status_reason } : {}),
    ...(n.state === "COMPLETED" ? { completed_at: new Date().toISOString() } : {}),
  });
}

/** Marks every artifact built at or after `from` as stale so it is recomputed, never reused. */
async function invalidateFrom(db: SupabaseClient, run: RunRow, from: WorkflowState) {
  const states = downstreamOf(from);
  await db.from("workflow_steps").update({ status: "invalidated" }).eq("run_id", run.id).in("state", states).in("status", ["completed", "skipped"]);
  await db.from("requirements").update({ status: "superseded" }).eq("run_id", run.id).eq("status", "active");
  await db.from("decisions").update({ status: "superseded", resolved_at: new Date().toISOString() }).eq("run_id", run.id).eq("status", "pending");
  const ctx = parseContext(run.context);
  if (ctx.promptId) {
    await db.from("prompt_versions").update({ release_status: "stale" }).eq("prompt_id", ctx.promptId).neq("release_status", "stale");
  }
}

function stepKey(run: RunRow, state: WorkflowState, suffix = "") {
  return `${run.id}:${state}:v${run.requirement_version}:r${run.interview_round}${suffix ? `:${suffix}` : ""}`;
}

async function findStep(db: SupabaseClient, key: string) {
  const { data } = await db.from("workflow_steps").select("*").eq("idempotency_key", key).maybeSingle();
  return data ? stepRow.parse(data) : null;
}

async function recordStep(
  db: SupabaseClient,
  run: RunRow,
  state: WorkflowState,
  key: string,
  fields: { status: "completed" | "skipped" | "failed"; output?: Record<string, unknown>; model_id?: string | null; routing?: RoutingRecord; error?: string },
) {
  const row = {
    run_id: run.id,
    workspace_id: run.workspace_id,
    state,
    idempotency_key: key,
    requirement_version: run.requirement_version,
    status: fields.status,
    output: fields.output ?? {},
    model_id: fields.model_id ?? null,
    routing: fields.routing ?? {},
    error: fields.error ?? null,
    finished_at: new Date().toISOString(),
  };
  const { error } = await db.from("workflow_steps").upsert(row, { onConflict: "idempotency_key" });
  if (error) throw new Error(`Could not record step: ${error.message}`);
}

async function postMessage(
  db: SupabaseClient,
  run: RunRow,
  m: { role: "assistant" | "event" | "user"; kind: string; content: string; payload?: Record<string, unknown>; authorId?: string },
) {
  const { error } = await db.from("messages").insert({
    conversation_id: run.conversation_id,
    workspace_id: run.workspace_id,
    author_id: m.role === "user" ? m.authorId : null,
    role: m.role,
    kind: m.kind,
    content: m.content,
    payload: m.payload ?? {},
  });
  if (error) throw new Error(`Could not save message: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Advance loop
// ---------------------------------------------------------------------------

export type AdvanceResult = { state: WorkflowState; needs: "nothing" | "answers" | "approval" | "stream" | "resume" | "done" };

function needsFor(state: WorkflowState): AdvanceResult["needs"] {
  if (state === "REQUIREMENT_INTERVIEW") return "answers";
  if (state === "AWAITING_USER_APPROVAL") return "approval";
  if (state === "PROMPT_GENERATION") return "stream";
  if (state === "PAUSED") return "resume";
  if (isTerminal(state)) return "done";
  return "nothing";
}

export async function advance(session: Session, runId: string, signal?: AbortSignal): Promise<AdvanceResult> {
  let run = await loadRun(session.db, runId);
  if (run.owner_id !== session.userId) throw new Error("Only the person who started this session can advance it.");
  if (isTerminal(run.state) || run.state === "PAUSED") return { state: run.state, needs: needsFor(run.state) };

  const budget = await loadBudget(session.db, run.workspace_id);
  const exec: ExecContext = {
    db: session.db,
    workspaceId: run.workspace_id,
    runId: run.id,
    userId: session.userId,
    confidential: await loadConfidential(session.db, run.workspace_id),
    budget,
    signal,
  };

  run = await acquireLease(session.db, run);
  try {
    for (let i = 0; i < MAX_STEPS_PER_ADVANCE; i++) {
      if (signal?.aborted) break;
      const outcome = await runStep(exec, run);
      if (outcome.kind === "wait") break;
      run = await applyEvent({ db: session.db, budget }, run, outcome.event, { context: outcome.context });
      if (isTerminal(run.state) || run.state === "PAUSED") break;
      // Generation streams through its own endpoint unless its draft already exists.
      if (run.state === "PROMPT_GENERATION" && !(await generationDraft(session.db, run))) break;
    }
  } catch (err) {
    run = await loadRun(session.db, runId);
    if (err instanceof PauseError) {
      const ctx = parseContext(run.context);
      ctx.pause = { kind: err.kind, message: err.message, at: new Date().toISOString() };
      await recordStep(session.db, run, run.state, stepKey(run, run.state, `pause-${Date.now()}`), {
        status: "failed",
        error: err.message,
        routing: err.routing,
      });
      run = await applyEvent({ db: session.db, budget }, run, { type: "PAUSE", reason: err.message }, { context: ctx, status_reason: err.message });
      await postMessage(session.db, run, { role: "event", kind: "notice", content: err.message, payload: { pause: err.kind } });
    } else if (err instanceof StepError && err.category === "aborted") {
      // Cancelled by the person mid-step; state is unchanged and the step can be retried.
    } else if (err instanceof ConflictError) {
      throw err;
    } else {
      const message = err instanceof Error ? err.message : "Unexpected error.";
      await recordStep(session.db, run, run.state, stepKey(run, run.state, `error-${Date.now()}`), {
        status: "failed",
        error: message,
        routing: err instanceof StepError ? err.routing : undefined,
      });
      const ctx = parseContext(run.context);
      ctx.pause = { kind: "error", message, at: new Date().toISOString() };
      run = await applyEvent({ db: session.db, budget }, run, { type: "PAUSE", reason: message }, { context: ctx, status_reason: message });
      await postMessage(session.db, run, { role: "event", kind: "error", content: `${STAGES[run.resume_state ?? run.state].label} stopped: ${message} You can retry.` });
    }
  } finally {
    const latest = await loadRun(session.db, runId);
    if (latest.lease_until) await releaseLease(session.db, latest).catch(() => undefined);
  }
  const final = await loadRun(session.db, runId);
  return { state: final.state, needs: needsFor(final.state) };
}

type StepOutcome = { kind: "event"; event: WorkflowEvent; context?: RunContext } | { kind: "wait" };

async function runStep(exec: ExecContext, run: RunRow): Promise<StepOutcome> {
  const db = exec.db;
  const ctx = parseContext(run.context);
  const state = run.state;
  const key = stepKey(run, state);

  switch (state) {
    case "INPUT_RECEIVED": {
      await recordStep(db, run, state, key, { status: "completed", output: { chars: ctx.input.length } });
      return { kind: "event", event: { type: "STEP_DONE" } };
    }

    case "INPUT_ANALYSIS": {
      const analysis = analyzeInput(ctx.input);
      ctx.inputAnalysis = analysis;
      await recordStep(db, run, state, key, { status: "completed", output: analysis });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "INTENT_ANALYSIS": {
      const done = await findStep(db, key);
      if (done?.status === "completed" && ctx.intent) return { kind: "event", event: { type: "STEP_DONE" } };
      const { data: langPref } = await db.from("user_preferences").select("communication_language").eq("user_id", run.owner_id).maybeSingle();
      const pref = (langPref?.communication_language as string | undefined) ?? "auto";
      const material = [
        untrusted("request", ctx.input),
        `Input analysis (deterministic): ${JSON.stringify(ctx.inputAnalysis)}`,
        `The person's language setting: ${pref === "auto" ? "match the language they wrote in" : pref}.`,
      ].join("\n\n");
      const { value, modelId, routing } = await runModelTask(exec, {
        role: "intent",
        purpose: "intent_analysis",
        idempotencyKey: key,
        inputText: INTENT_INSTRUCTIONS + material,
        call: async (id, maxOutputTokens, abortSignal) => {
          const r = await generateText({
            model: gateway(id),
            system: INTENT_INSTRUCTIONS,
            prompt: material,
            output: Output.object({ schema: intentSchema }),
            maxOutputTokens,
            abortSignal,
            maxRetries: 1,
          });
          return { value: r.output, usage: r.usage, providerMetadata: r.providerMetadata, requestId: r.response.id };
        },
      });
      ctx.intent = value;
      await recordStep(db, run, state, key, { status: "completed", output: value, model_id: modelId, routing });
      await postMessage(db, run, {
        role: "assistant",
        kind: "analysis",
        content: value.primaryObjective,
        payload: {
          statedFacts: value.statedFacts,
          inferences: value.inferences,
          ambiguities: value.ambiguities,
          conflicts: value.conflicts,
          domain: `${value.domain}${value.subdomain ? ` / ${value.subdomain}` : ""}`,
          targetPlatform: value.targetPlatform,
          modelId,
        },
      });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "CONTEXT_RETRIEVAL": {
      const { data: prefs } = await db.from("user_preferences").select("memory_enabled").eq("user_id", run.owner_id).maybeSingle();
      let memory: { kind: string; content: string }[] = [];
      if (prefs?.memory_enabled !== false) {
        const { data } = await db
          .from("memory_entries")
          .select("kind, content")
          .eq("workspace_id", run.workspace_id)
          .order("updated_at", { ascending: false })
          .limit(200);
        memory = rankMemory(data ?? [], `${ctx.input} ${ctx.intent?.primaryObjective ?? ""} ${ctx.intent?.domain ?? ""}`, 8);
      }
      ctx.memory = memory;
      await recordStep(db, run, state, key, {
        status: "completed",
        output: { memoryEnabled: prefs?.memory_enabled !== false, retrieved: memory.length },
      });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "RESEARCH": {
      const needed = ctx.intent?.researchNeeded.needed ?? false;
      const reason = needed
        ? `Research is not available in this build. The request needs verified facts (${ctx.intent?.researchNeeded.reason}); those points will be marked unresolved instead of guessed.`
        : "Not needed for this request.";
      await recordStep(db, run, state, key, { status: "skipped", output: { needed, reason } });
      if (needed) await postMessage(db, run, { role: "event", kind: "notice", content: reason });
      return { kind: "event", event: { type: "STEP_SKIPPED", reason } };
    }

    case "REQUIREMENT_INTERVIEW": {
      const open = ctx.rounds.find((r) => r.requirementVersion === run.requirement_version && r.answers === null && r.questions.length > 0);
      if (open) return { kind: "wait" };
      if (run.interview_round >= exec.budget.max_interview_rounds) {
        await recordStep(db, run, state, key, { status: "completed", output: { sufficient: true, reason: "round limit reached" } });
        return { kind: "event", event: { type: "INTERVIEW_SUFFICIENT" } };
      }
      const material = [
        untrusted("request", ctx.input),
        `Intent analysis:\n${JSON.stringify(ctx.intent)}`,
        ctx.memory.length ? untrusted("memory", ctx.memory.map((m) => `- (${m.kind}) ${m.content}`).join("\n")) : "",
        ctx.rounds.length ? untrusted("previous rounds", interviewTranscript(ctx.rounds)) : "No questions asked yet.",
        `This is round ${run.interview_round + 1} of at most ${exec.budget.max_interview_rounds}.`,
        `replyLanguage: ${ctx.intent?.replyLanguage ?? "en"}. Write questions, options and rationale in that language.`,
      ]
        .filter(Boolean)
        .join("\n\n");
      const { value, modelId, routing } = await runModelTask(exec, {
        role: "interview",
        purpose: "requirement_interview",
        idempotencyKey: key,
        inputText: INTERVIEW_INSTRUCTIONS + material,
        call: async (id, maxOutputTokens, abortSignal) => {
          const r = await generateText({
            model: gateway(id),
            system: INTERVIEW_INSTRUCTIONS,
            prompt: material,
            output: Output.object({ schema: interviewSchema }),
            maxOutputTokens,
            abortSignal,
            maxRetries: 1,
          });
          return { value: r.output, usage: r.usage, providerMetadata: r.providerMetadata, requestId: r.response.id };
        },
      });
      await recordStep(db, run, state, key, { status: "completed", output: value, model_id: modelId, routing });
      if (value.sufficient || value.questions.length === 0) {
        return { kind: "event", event: { type: "INTERVIEW_SUFFICIENT" } };
      }
      const round = nextRoundNumber(ctx);
      ctx.rounds.push({
        round,
        requirementVersion: run.requirement_version,
        rationale: value.rationale,
        questions: value.questions,
        answers: null,
        note: "",
        answeredAt: null,
      });
      await postMessage(db, run, {
        role: "assistant",
        kind: "questions",
        content: value.rationale,
        payload: { round, questions: value.questions, modelId },
      });
      return { kind: "event", event: { type: "QUESTIONS_ASKED" }, context: ctx };
    }

    case "REQUIREMENT_REVIEW": {
      const material = [
        untrusted("request", ctx.input),
        `Intent analysis:\n${JSON.stringify(ctx.intent)}`,
        ctx.rounds.length ? untrusted("interview", interviewTranscript(ctx.rounds)) : "No interview was needed.",
        ctx.memory.length ? untrusted("memory", ctx.memory.map((m) => `- (${m.kind}) ${m.content}`).join("\n")) : "",
        `Final prompt language: ${ctx.outputLanguage}.`,
      ]
        .filter(Boolean)
        .join("\n\n");
      const { value, modelId, routing } = await runModelTask(exec, {
        role: "requirements",
        purpose: "requirement_document",
        idempotencyKey: key,
        inputText: REQUIREMENTS_INSTRUCTIONS + material,
        call: async (id, maxOutputTokens, abortSignal) => {
          const r = await generateText({
            model: gateway(id),
            system: REQUIREMENTS_INSTRUCTIONS,
            prompt: material,
            output: Output.object({ schema: requirementsSchema }),
            maxOutputTokens,
            abortSignal,
            maxRetries: 1,
          });
          return { value: r.output, usage: r.usage, providerMetadata: r.providerMetadata, requestId: r.response.id };
        },
      });
      const version = run.requirement_version;
      await db.from("requirements").update({ status: "superseded" }).eq("run_id", run.id).eq("status", "active");
      const rows = value.requirements.map((r, i) => ({
        run_id: run.id,
        workspace_id: run.workspace_id,
        ref: `R-${String(i + 1).padStart(3, "0")}`,
        version,
        section: r.section,
        statement: r.statement,
        classification: r.classification,
        source: r.source,
      }));
      const { error: reqErr } = await db.from("requirements").upsert(rows, { onConflict: "run_id,ref,version" });
      if (reqErr) throw new Error(`Could not save requirements: ${reqErr.message}`);

      const counts = countBy(value.requirements.map((r) => r.classification));
      const { error: decErr } = await db.from("decisions").insert({
        run_id: run.id,
        workspace_id: run.workspace_id,
        kind: "requirements_baseline",
        title: `Approve requirements v${version + 1}`,
        proposal: `Write the prompt from these ${rows.length} requirements: ${counts.mandatory ?? 0} mandatory, ${counts.recommended ?? 0} recommended, ${counts.assumed ?? 0} assumed, ${counts.unresolved ?? 0} unresolved.`,
        reason: "The prompt is written against this list. Approving it locks the baseline; editing an answer later re-opens it.",
        alternatives: ["Reject with a note to adjust the requirements", "Edit an earlier answer"],
        advantages: ["The prompt traces to requirements you approved"],
        disadvantages: (counts.assumed ?? 0) + (counts.unresolved ?? 0) > 0 ? ["Includes assumptions you have not confirmed"] : [],
        cost_implication: "Writing uses the workspace AI budget. Each model call reserves its estimated cost first and the session pauses rather than go over the limit.",
        recommendation: (counts.unresolved ?? 0) > 0 ? "Review the unresolved items before approving." : "Approve if the list matches what you want.",
        workflow_version: run.version,
        requirement_version: version,
      });
      if (decErr) throw new Error(`Could not record decision: ${decErr.message}`);

      ctx.title = value.title;
      ctx.objectiveSummary = value.objectiveSummary;
      await recordStep(db, run, state, key, { status: "completed", output: { title: value.title, count: rows.length, counts }, model_id: modelId, routing });
      await postMessage(db, run, {
        role: "assistant",
        kind: "requirements",
        content: value.objectiveSummary,
        payload: { title: value.title, version, count: rows.length, counts, modelId },
      });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "AWAITING_USER_APPROVAL":
      return { kind: "wait" };

    case "PROMPT_STRATEGY": {
      const requirements = await activeRequirements(db, run);
      const material = [
        `Objective: ${ctx.objectiveSummary}`,
        `Target platform (from intent): ${ctx.intent?.targetPlatform ?? "unknown"}`,
        `Domain: ${ctx.intent?.domain} / ${ctx.intent?.subdomain}`,
        untrusted("requirements", formatRequirements(requirements)),
      ].join("\n\n");
      const { value, modelId, routing } = await runModelTask(exec, {
        role: "strategy",
        purpose: "prompt_strategy",
        idempotencyKey: key,
        inputText: STRATEGY_INSTRUCTIONS + material,
        call: async (id, maxOutputTokens, abortSignal) => {
          const r = await generateText({
            model: gateway(id),
            system: STRATEGY_INSTRUCTIONS,
            prompt: material,
            output: Output.object({ schema: strategySchema }),
            maxOutputTokens,
            abortSignal,
            maxRetries: 1,
          });
          return { value: r.output, usage: r.usage, providerMetadata: r.providerMetadata, requestId: r.response.id };
        },
      });
      ctx.strategy = value;
      await recordStep(db, run, state, key, { status: "completed", output: value, model_id: modelId, routing });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "PROMPT_GENERATION": {
      const draft = await generationDraft(db, run);
      if (!draft) return { kind: "wait" };
      const traceKey = stepKey(run, state, "trace");
      if ((await findStep(db, traceKey))?.status === "completed" && ctx.trace && ctx.promptVersionId) {
        return { kind: "event", event: { type: "STEP_DONE" } };
      }
      const requirements = await activeRequirements(db, run);
      const material = [untrusted("requirements", formatRequirements(requirements)), untrusted("prompt", draft.body)].join("\n\n");
      const { value, modelId, routing } = await runModelTask(exec, {
        role: "requirements",
        purpose: "coverage_trace",
        idempotencyKey: traceKey,
        inputText: TRACE_INSTRUCTIONS + material,
        call: async (id, maxOutputTokens, abortSignal) => {
          const r = await generateText({
            model: gateway(id),
            system: TRACE_INSTRUCTIONS,
            prompt: material,
            output: Output.object({ schema: traceSchema }),
            maxOutputTokens,
            abortSignal,
            maxRetries: 1,
          });
          return { value: r.output, usage: r.usage, providerMetadata: r.providerMetadata, requestId: r.response.id };
        },
      });
      ctx.trace = value;
      await recordStep(db, run, state, traceKey, { status: "completed", output: { issues: value.issues.length }, model_id: modelId, routing });
      const ids = await savePromptVersion(db, run, ctx, draft.body, draft.modelId, value);
      ctx.promptId = ids.promptId;
      ctx.promptVersionId = ids.versionId;
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    case "INDEPENDENT_REVIEW":
    case "REVIEW_RECONCILIATION":
    case "ANTI_SLOP_REFINEMENT":
    case "EXECUTION_TESTING": {
      const reasons: Record<string, string> = {
        INDEPENDENT_REVIEW: "Independent cross-model review is not available in this build, so this prompt has not been reviewed by separate models.",
        REVIEW_RECONCILIATION: "No reviews to reconcile.",
        ANTI_SLOP_REFINEMENT: "The model-based editorial pass is not available in this build. Generic phrasing is checked deterministically at release.",
        EXECUTION_TESTING: "Execution testing is not available in this build. The prompt has not been run against sample inputs.",
      };
      const reason = reasons[state]!;
      await recordStep(db, run, state, key, { status: "skipped", output: { reason } });
      return { kind: "event", event: { type: "STEP_SKIPPED", reason } };
    }

    case "FINAL_VALIDATION": {
      const requirements = await activeRequirements(db, run);
      const { count: pending } = await db
        .from("decisions")
        .select("id", { count: "exact", head: true })
        .eq("run_id", run.id)
        .eq("status", "pending");
      const { data: version } = await db.from("prompt_versions").select("body").eq("id", ctx.promptVersionId!).single();
      const result = runReleaseGates({
        body: String(version?.body ?? ""),
        requirements,
        coverage: ctx.trace?.coverage ?? [],
        pendingDecisions: pending ?? 0,
        plannedSections: ctx.strategy?.sections ?? [],
        userMaterial: `${ctx.input}\n${interviewTranscript(ctx.rounds)}`,
        traceIssues: ctx.trace?.issues ?? [],
      });
      await db
        .from("prompt_versions")
        .update({ validation: result, release_status: "draft", testing_status: "static_review_only" })
        .eq("id", ctx.promptVersionId!);
      await recordStep(db, run, state, key, { status: "completed", output: result });
      await postMessage(db, run, {
        role: "assistant",
        kind: "prompt",
        content: ctx.title ?? "Master prompt",
        payload: { promptId: ctx.promptId, versionId: ctx.promptVersionId, passed: result.passed },
      });
      return { kind: "event", event: { type: "STEP_DONE" }, context: ctx };
    }

    default:
      return { kind: "wait" };
  }
}

// ---------------------------------------------------------------------------
// Person-driven events
// ---------------------------------------------------------------------------

export async function submitAnswers(session: Session, runId: string, round: number, answers: Record<string, Answer>, note: string) {
  let run = await loadRun(session.db, runId);
  if (run.owner_id !== session.userId) throw new Error("Only the session owner can answer.");
  const budget = await loadBudget(session.db, run.workspace_id);
  const ctx = parseContext(run.context);
  const target = ctx.rounds.find((r) => r.round === round);
  if (!target) throw new Error("That question round does not exist.");

  const known = new Set(target.questions.map((q) => q.id));
  for (const id of Object.keys(answers)) if (!known.has(id)) throw new Error(`Unknown question ${id}.`);
  for (const q of target.questions) {
    const a = answers[q.id];
    const empty = !a || (!a.value.trim() && !a.skipped && !a.delegated);
    if (empty && !q.optional) throw new Error(`“${q.question}” needs an answer, or delegate it.`);
  }

  const isEdit = target.answers !== null;
  target.answers = Object.fromEntries(
    target.questions.map((q) => [q.id, answers[q.id] ?? { value: "", skipped: true, delegated: false }]),
  );
  target.note = note.trim();
  target.answeredAt = new Date().toISOString();

  await postMessage(session.db, run, {
    role: "user",
    kind: "answers",
    authorId: session.userId,
    content: isEdit ? `Edited answers for round ${round}` : `Answered round ${round}`,
    payload: { round, answers: target.answers, note: target.note, edited: isEdit },
  });

  if (isEdit && run.state !== "REQUIREMENT_INTERVIEW") {
    // Approved requirements changed: invalidate downstream artifacts and re-open the interview.
    // Rounds asked after the edited one were based on the old answers and are retired.
    ctx.rounds = ctx.rounds.filter((r) => r.round <= round).map((r) => ({ ...r, requirementVersion: run.requirement_version + 1 }));
    ctx.trace = undefined;
    ctx.strategy = undefined;
    ctx.promptVersionId = undefined;
    run = await applyEvent({ db: session.db, budget }, run, { type: "REQUIREMENT_EDITED" }, { context: ctx, status_reason: null });
    await postMessage(session.db, run, {
      role: "event",
      kind: "notice",
      content: "Requirements re-opened. Anything built on the old answers is marked out of date and will be rebuilt.",
    });
    return run;
  }
  if (run.state !== "REQUIREMENT_INTERVIEW") throw new Error("No questions are waiting for answers.");
  return applyEvent({ db: session.db, budget }, run, { type: "ANSWERS_SUBMITTED" }, { context: ctx });
}

export async function decide(session: Session, runId: string, decisionId: string, verdict: "approved" | "rejected", note: string) {
  let run = await loadRun(session.db, runId);
  if (run.owner_id !== session.userId) throw new Error("Only the session owner can decide.");
  if (run.state !== "AWAITING_USER_APPROVAL") throw new Error("Nothing is awaiting approval.");
  if (verdict === "rejected" && !note.trim()) throw new Error("Say what should change, so the next round can address it.");
  const budget = await loadBudget(session.db, run.workspace_id);

  const { data: d } = await session.db.from("decisions").select("*").eq("id", decisionId).eq("run_id", runId).single();
  const decision = decisionRow.parse(d);
  if (decision.status !== "pending") throw new Error("This decision was already made.");

  const { error: apErr } = await session.db.from("approvals").insert({
    decision_id: decision.id,
    run_id: run.id,
    workspace_id: run.workspace_id,
    user_id: session.userId,
    verdict,
    scope: decision.title,
    note: note.trim(),
    workflow_version: run.version,
  });
  if (apErr) throw new Error(apErr.code === "23505" ? "This decision was already made." : apErr.message);
  await session.db
    .from("decisions")
    .update({ status: verdict, resolved_at: new Date().toISOString() })
    .eq("id", decision.id)
    .eq("status", "pending");
  await session.db.rpc("record_audit", {
    p_workspace: run.workspace_id,
    p_action: `decision.${verdict}`,
    p_target_type: "decision",
    p_target_id: decision.id,
    p_metadata: { run: run.id, kind: decision.kind, workflow_version: run.version },
  });

  if (verdict === "rejected") {
    const ctx = parseContext(run.context);
    const nextVersion = run.requirement_version + 1;
    ctx.rounds = ctx.rounds.map((r) => ({ ...r, requirementVersion: nextVersion }));
    ctx.rounds.push({
      round: nextRoundNumber(ctx),
      requirementVersion: nextVersion,
      rationale: "Requirements rejected",
      questions: [],
      answers: {},
      note: note.trim(),
      answeredAt: new Date().toISOString(),
    });
    run = await applyEvent({ db: session.db, budget }, run, { type: "REJECTED", note }, { context: ctx });
    return casUpdate(session.db, run, { requirement_version: nextVersion });
  }

  const { count } = await session.db
    .from("decisions")
    .select("id", { count: "exact", head: true })
    .eq("run_id", runId)
    .eq("status", "pending");
  if ((count ?? 0) > 0) return run;
  return applyEvent({ db: session.db, budget }, run, { type: "APPROVED" });
}

export async function control(session: Session, runId: string, action: "cancel" | "resume") {
  const run = await loadRun(session.db, runId);
  if (run.owner_id !== session.userId) throw new Error("Only the session owner can do that.");
  const budget = await loadBudget(session.db, run.workspace_id);
  if (action === "cancel") return applyEvent({ db: session.db, budget }, run, { type: "CANCEL" }, { status_reason: "Cancelled by you." });
  const ctx = parseContext(run.context);
  ctx.pause = undefined;
  const resumed = await applyEvent({ db: session.db, budget }, run, { type: "RESUME" }, { context: ctx, status_reason: null });
  return resumed;
}

/** Pauses a run with a reason the person can act on (budget, no eligible model, key problem). */
export async function pauseRun(session: Session, runId: string, err: PauseError) {
  const run = await loadRun(session.db, runId);
  if (run.state === "PAUSED" || isTerminal(run.state)) return run;
  const budget = await loadBudget(session.db, run.workspace_id);
  const ctx = parseContext(run.context);
  ctx.pause = { kind: err.kind, message: err.message, at: new Date().toISOString() };
  await recordStep(session.db, run, run.state, stepKey(run, run.state, `pause-${Date.now()}`), { status: "failed", error: err.message, routing: err.routing });
  const paused = await applyEvent({ db: session.db, budget }, run, { type: "PAUSE", reason: err.message }, { context: ctx, status_reason: err.message });
  await postMessage(session.db, paused, { role: "event", kind: "notice", content: err.message, payload: { pause: err.kind } });
  return paused;
}

// ---------------------------------------------------------------------------
// Generation (streamed by /api/runs/[id]/generate)
// ---------------------------------------------------------------------------

export function generationKey(run: RunRow) {
  return stepKey(run, "PROMPT_GENERATION");
}

export async function generationDraft(db: SupabaseClient, run: RunRow): Promise<{ body: string; modelId: string } | null> {
  const step = await findStep(db, generationKey(run));
  if (step?.status !== "completed") return null;
  const body = step.output.body;
  return typeof body === "string" && body.trim() ? { body, modelId: step.model_id ?? "" } : null;
}

export async function prepareGeneration(session: Session, runId: string) {
  const run = await loadRun(session.db, runId);
  if (run.owner_id !== session.userId) throw new Error("Only the session owner can generate.");
  if (run.state !== "PROMPT_GENERATION") throw new Error("This session is not ready to write the prompt.");
  const ctx = parseContext(run.context);
  const requirements = await activeRequirements(session.db, run);
  const budget = await loadBudget(session.db, run.workspace_id);
  const confidential = await loadConfidential(session.db, run.workspace_id);
  const material = [
    `Title: ${ctx.title}`,
    `Objective: ${ctx.objectiveSummary}`,
    `Target platform: ${ctx.strategy?.targetPlatform ?? ctx.intent?.targetPlatform ?? "general-purpose AI assistant"}`,
    `Techniques: ${ctx.strategy?.techniques.map((t) => `${t.technique} (${t.why})`).join("; ")}`,
    `Sections, in order: ${ctx.strategy?.sections.join(", ")}`,
    `Length: ${ctx.strategy?.lengthGuidance}. Platform notes: ${ctx.strategy?.notes}`,
    `Write the prompt in: ${ctx.outputLanguage === "en" ? "English" : ctx.outputLanguage}.`,
    untrusted("requirements", formatRequirements(requirements)),
    untrusted("original request", ctx.input),
  ].join("\n\n");
  return { run, ctx, budget, confidential, material, system: GENERATION_INSTRUCTIONS };
}

export async function recordGeneration(
  session: Session,
  run: RunRow,
  result: { body: string; modelId: string; routing: RoutingRecord },
) {
  await recordStep(session.db, run, "PROMPT_GENERATION", generationKey(run), {
    status: "completed",
    output: { body: result.body, chars: result.body.length },
    model_id: result.modelId,
    routing: result.routing,
  });
}

async function savePromptVersion(
  db: SupabaseClient,
  run: RunRow,
  ctx: RunContext,
  body: string,
  modelId: string,
  trace: RunContext["trace"],
): Promise<{ promptId: string; versionId: string }> {
  let promptId = ctx.promptId;
  if (!promptId) {
    const { data, error } = await db
      .from("prompts")
      .insert({ workspace_id: run.workspace_id, owner_id: run.owner_id, run_id: run.id, title: ctx.title ?? "Untitled prompt" })
      .select("id")
      .single();
    if (error) throw new Error(`Could not save prompt: ${error.message}`);
    promptId = data.id as string;
  } else {
    await db.from("prompts").update({ title: ctx.title ?? "Untitled prompt" }).eq("id", promptId);
  }
  const { data: last } = await db.from("prompt_versions").select("version").eq("prompt_id", promptId).order("version", { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;
  const strategy = trace?.executionStrategy;
  const { data, error } = await db
    .from("prompt_versions")
    .insert({
      prompt_id: promptId,
      workspace_id: run.workspace_id,
      version,
      requirement_version: run.requirement_version,
      objective_summary: ctx.objectiveSummary ?? "",
      body,
      execution_strategy: strategy
        ? [
            `Recommended platform: ${strategy.recommendedPlatform}`,
            strategy.requiredInputs.length ? `Inputs to have ready:\n${strategy.requiredInputs.map((i) => `- ${i}`).join("\n")}` : "",
            strategy.steps.length ? `Steps:\n${strategy.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
          ]
            .filter(Boolean)
            .join("\n\n")
        : "",
      requirement_trace: trace?.coverage ?? [],
      testing_status: "static_review_only",
      release_status: "draft",
      model_id: modelId,
      created_by: run.owner_id,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Could not save prompt version: ${error.message}`);
  return { promptId, versionId: data.id as string };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export async function activeRequirements(db: SupabaseClient, run: RunRow): Promise<RequirementRow[]> {
  const { data, error } = await db
    .from("requirements")
    .select("*")
    .eq("run_id", run.id)
    .eq("status", "active")
    .order("ref");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => requirementRow.parse(r));
}

function formatRequirements(reqs: RequirementRow[]): string {
  return reqs.map((r) => `${r.ref} [${r.classification}, ${r.section}] ${r.statement}`).join("\n");
}

function nextRoundNumber(ctx: RunContext): number {
  return ctx.rounds.reduce((m, r) => Math.max(m, r.round), 0) + 1;
}

function countBy(values: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

/** Keyword-overlap ranking. Retrieval instead of dumping all memory into every call. */
export function rankMemory(entries: { kind: string; content: string }[], query: string, limit: number) {
  const terms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  return entries
    .map((e) => ({ e, score: (e.content.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((t) => terms.has(t)).length + (e.kind === "preference" ? 0.5 : 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => ({ kind: x.e.kind, content: x.e.content }));
}
