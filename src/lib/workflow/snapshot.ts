import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decisionRow, messageRow, requirementRow, stepRow } from "@/lib/db/rows";
import { parseContext } from "./context";
import { loadRun } from "./orchestrator";
import type { WorkflowState } from "./machine";

export type PromptVersionView = {
  id: string;
  version: number;
  title: string;
  objectiveSummary: string;
  body: string;
  executionStrategy: string;
  trace: { ref: string; covered: boolean; where: string }[];
  validation: { passed: boolean; gates: { id: string; label: string; status: "pass" | "fail" | "warn"; detail: string; critical: boolean }[] } | null;
  testingStatus: string;
  releaseStatus: string;
  modelId: string | null;
  createdAt: string;
};

export type RunSnapshot = Awaited<ReturnType<typeof loadSnapshot>>;

/** Everything the Studio needs for one session, read under the user's RLS policies. */
export async function loadSnapshot(db: SupabaseClient, conversationId: string, userId: string) {
  const { data: conv, error } = await db
    .from("conversations")
    .select("id, title, owner_id, visibility, is_temporary, output_language, created_at")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!conv) return null;

  const { data: runRef } = await db.from("workflow_runs").select("id").eq("conversation_id", conversationId).single();
  const run = await loadRun(db, runRef!.id as string);
  const ctx = parseContext(run.context);

  const [messages, steps, requirements, decisions, usage] = await Promise.all([
    db.from("messages").select("id, role, kind, content, payload, created_at").eq("conversation_id", conversationId).order("created_at"),
    db.from("workflow_steps").select("*").eq("run_id", run.id).order("started_at"),
    db.from("requirements").select("*").eq("run_id", run.id).eq("status", "active").order("ref"),
    db.from("decisions").select("*").eq("run_id", run.id).order("created_at"),
    db.from("usage_events").select("model_id, purpose, status, cost_usd, reserved_usd, latency_ms").eq("run_id", run.id),
  ]);

  let prompt: PromptVersionView | null = null;
  if (ctx.promptVersionId) {
    const { data: v } = await db.from("prompt_versions").select("*").eq("id", ctx.promptVersionId).maybeSingle();
    if (v) {
      prompt = {
        id: v.id,
        version: v.version,
        title: ctx.title ?? "Master prompt",
        objectiveSummary: v.objective_summary,
        body: v.body,
        executionStrategy: v.execution_strategy,
        trace: Array.isArray(v.requirement_trace) ? v.requirement_trace : [],
        validation: v.validation && Array.isArray(v.validation.gates) ? v.validation : null,
        testingStatus: v.testing_status,
        releaseStatus: v.release_status,
        modelId: v.model_id,
        createdAt: v.created_at,
      };
    }
  }

  const usageRows = (usage.data ?? []) as { model_id: string; status: string; cost_usd: number | string; reserved_usd: number | string }[];
  const spent = usageRows.filter((u) => u.status === "settled").reduce((s, u) => s + Number(u.cost_usd), 0);

  return {
    conversation: {
      id: conv.id as string,
      title: conv.title as string,
      isTemporary: conv.is_temporary as boolean,
      outputLanguage: conv.output_language as string,
    },
    run: {
      id: run.id,
      state: run.state as WorkflowState,
      resumeState: run.resume_state,
      statusReason: run.status_reason,
      interviewRound: run.interview_round,
      requirementVersion: run.requirement_version,
      busy: Boolean(run.lease_until && Date.parse(run.lease_until) > Date.now()),
      isOwner: run.owner_id === userId,
    },
    context: {
      input: ctx.input,
      inputAnalysis: ctx.inputAnalysis ?? null,
      intent: ctx.intent ?? null,
      rounds: ctx.rounds,
      title: ctx.title ?? null,
      objectiveSummary: ctx.objectiveSummary ?? null,
      strategy: ctx.strategy ?? null,
      issues: ctx.trace?.issues ?? [],
      pause: ctx.pause ?? null,
      memoryUsed: ctx.memory.length,
    },
    messages: (messages.data ?? []).map((m) => messageRow.parse(m)),
    steps: (steps.data ?? []).map((s) => {
      const p = stepRow.parse(s);
      return { id: p.id, state: p.state, status: p.status, modelId: p.model_id, routing: p.routing, error: p.error, finishedAt: p.finished_at, output: p.state === "PROMPT_GENERATION" ? {} : p.output };
    }),
    requirements: (requirements.data ?? []).map((r) => requirementRow.parse(r)),
    decisions: (decisions.data ?? []).map((d) => decisionRow.parse(d)),
    prompt,
    usage: { spentUsd: spent, calls: usageRows.filter((u) => u.status === "settled").length },
  };
}
