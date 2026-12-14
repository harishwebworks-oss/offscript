import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LanguageModelUsage } from "ai";
import { registryRow, toRegistryModel, type BudgetRow } from "@/lib/db/rows";
import { createServiceClient } from "@/lib/supabase/server";
import { ROLE_PREFERENCES, type ModelRole } from "./catalog";
import { categorizeError, describeError, FALLBACK_CATEGORIES, type ErrorCategory } from "./errors";
import { estimateCostUsd, estimateTokens, routeModel, type RegistryModel } from "./router";

export const MAX_MODEL_ATTEMPTS = 3;
const CALL_TIMEOUT_MS = 120_000;

export type ExecContext = {
  db: SupabaseClient;
  workspaceId: string;
  runId: string;
  userId: string;
  confidential: boolean;
  budget: BudgetRow;
  signal?: AbortSignal;
};

export type Attempt = { modelId: string; outcome: "ok" | ErrorCategory; costUsd?: number; latencyMs?: number };

export type RoutingRecord = { role: ModelRole; explanation: string; attempts: Attempt[]; rejected: { modelId: string; reason: string }[] };

export class PauseError extends Error {
  constructor(
    message: string,
    readonly kind: "budget" | "no_model" | "auth" | "quota",
    readonly routing?: RoutingRecord,
  ) {
    super(message);
    this.name = "PauseError";
  }
}

export class StepError extends Error {
  constructor(
    message: string,
    readonly category: ErrorCategory,
    readonly routing?: RoutingRecord,
  ) {
    super(message);
    this.name = "StepError";
  }
}

export type CallResult<T> = {
  value: T;
  usage: LanguageModelUsage;
  providerMetadata?: Record<string, Record<string, unknown> | undefined>;
  requestId?: string;
};

export async function loadRegistry(db: SupabaseClient, workspaceId: string): Promise<RegistryModel[]> {
  const { data, error } = await db.from("model_registry").select("*").eq("workspace_id", workspaceId);
  if (error) throw new Error(`Could not load the model registry: ${error.message}`);
  return (data ?? []).map((r) => toRegistryModel(registryRow.parse(r)));
}

function gatewayCost(meta: CallResult<unknown>["providerMetadata"]): number | null {
  const raw = meta?.gateway?.cost;
  const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Runs one model task with routing, atomic budget reservation, bounded fallback and usage
 * settlement. Paid fallback cannot happen silently: when paid usage is off, models the
 * Gateway reports as outside the free tier are excluded and the run pauses if none remain.
 */
export async function runModelTask<T>(
  ctx: ExecContext,
  opts: {
    role: ModelRole;
    purpose: string;
    idempotencyKey: string;
    inputText: string;
    call: (modelId: string, maxOutputTokens: number, signal: AbortSignal) => Promise<CallResult<T>>;
  },
): Promise<{ value: T; modelId: string; routing: RoutingRecord }> {
  const registry = await loadRegistry(ctx.db, ctx.workspaceId);
  const maxOut = ROLE_PREFERENCES[opts.role].maxOutputTokens;
  const inTok = estimateTokens(opts.inputText);
  const attempts: Attempt[] = [];
  const tried: string[] = [];
  let lastRejected: RoutingRecord["rejected"] = [];
  let firstExplanation = "";

  for (let i = 0; i < MAX_MODEL_ATTEMPTS; i++) {
    const decision = routeModel(registry, {
      role: opts.role,
      estimatedInputTokens: inTok,
      confidential: ctx.confidential,
      allowPaid: ctx.budget.allow_paid,
      exclude: tried,
    });
    lastRejected = decision.rejected;
    if (!firstExplanation) firstExplanation = decision.explanation;
    const routing = (): RoutingRecord => ({ role: opts.role, explanation: firstExplanation, attempts, rejected: lastRejected });

    const model = decision.model;
    if (!model) {
      throw new PauseError(
        attempts.length
          ? `Every eligible model failed for this step (${attempts.map((a) => `${a.modelId}: ${a.outcome}`).join(", ")}).`
          : decision.explanation,
        "no_model",
        routing(),
      );
    }
    tried.push(model.modelId);

    const reserveUsd = Number(estimateCostUsd(model, inTok, maxOut).toFixed(6));
    const { data: reservationId, error: reserveError } = await ctx.db.rpc("reserve_usage", {
      p_workspace: ctx.workspaceId,
      p_run: ctx.runId,
      p_model: model.modelId,
      p_purpose: opts.purpose,
      p_key: `${opts.idempotencyKey}:${model.modelId}`,
      p_amount: reserveUsd,
    });
    if (reserveError) {
      if (reserveError.message.includes("budget_exceeded")) {
        throw new PauseError(
          `This step needs about $${reserveUsd.toFixed(4)} on ${model.displayName}, which would exceed the monthly AI budget.`,
          "budget",
          routing(),
        );
      }
      throw new StepError(`Could not reserve budget: ${reserveError.message}`, "unknown", routing());
    }

    const started = Date.now();
    const signal = ctx.signal
      ? AbortSignal.any([ctx.signal, AbortSignal.timeout(CALL_TIMEOUT_MS)])
      : AbortSignal.timeout(CALL_TIMEOUT_MS);
    try {
      const result = await opts.call(model.modelId, maxOut, signal);
      const latencyMs = Date.now() - started;
      const inputTokens = result.usage.inputTokens ?? inTok;
      const outputTokens = result.usage.outputTokens ?? maxOut;
      const reported = gatewayCost(result.providerMetadata);
      const cost = reported ?? estimateCostUsd(model, inputTokens, outputTokens);
      await ctx.db.rpc("settle_usage", {
        p_id: reservationId,
        p_cost: Number(cost.toFixed(6)),
        p_cost_source: reported === null ? "registry_estimate" : "gateway",
        p_input_tokens: inputTokens,
        p_output_tokens: outputTokens,
        p_latency_ms: latencyMs,
        p_request_id: result.requestId ?? null,
      });
      attempts.push({ modelId: model.modelId, outcome: "ok", costUsd: cost, latencyMs });
      // With paid usage off the owner has declared the Gateway team is on the free tier,
      // so a successful call is evidence the model is free-tier eligible.
      if (!ctx.budget.allow_paid && model.freeTierStatus !== "eligible") {
        await markRegistry(ctx.workspaceId, model.modelId, { free_tier_status: "eligible" });
      }
      return { value: result.value, modelId: model.modelId, routing: routing() };
    } catch (err) {
      const category = ctx.signal?.aborted ? "aborted" : categorizeError(err);
      await ctx.db.rpc("release_usage", { p_id: reservationId, p_error_category: category });
      attempts.push({ modelId: model.modelId, outcome: category, latencyMs: Date.now() - started });

      if (category === "free_tier_ineligible") {
        await markRegistry(ctx.workspaceId, model.modelId, { free_tier_status: "ineligible" });
        const m = registry.find((r) => r.modelId === model.modelId);
        if (m) m.freeTierStatus = "ineligible";
      } else if (category === "rate_limited") {
        await markRegistry(ctx.workspaceId, model.modelId, { rate_limited_until: new Date(Date.now() + 60_000).toISOString() });
      }

      if (category === "aborted") throw new StepError("Stopped.", "aborted", routing());
      if (category === "auth") throw new PauseError(describeError(category), "auth", routing());
      if (category === "quota_exhausted") throw new PauseError(describeError(category), "quota", routing());
      if (!FALLBACK_CATEGORIES.has(category)) throw new StepError(describeError(category), category, routing());
      // Otherwise: loop and route to the next eligible model.
    }
  }

  throw new PauseError(
    `Stopped after ${MAX_MODEL_ATTEMPTS} model attempts (${attempts.map((a) => `${a.modelId}: ${a.outcome}`).join(", ")}).`,
    "no_model",
    { role: opts.role, explanation: firstExplanation, attempts, rejected: lastRejected },
  );
}

/**
 * Registry observations (free-tier status, rate limits) are facts about the shared
 * Gateway key, recorded on behalf of the workspace even when a member triggered them.
 */
async function markRegistry(workspaceId: string, modelId: string, patch: Record<string, unknown>) {
  const admin = createServiceClient();
  if (!admin) return;
  await admin.from("model_registry").update(patch).eq("workspace_id", workspaceId).eq("model_id", modelId);
}
