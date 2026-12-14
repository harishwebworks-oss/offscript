export type ErrorCategory =
  | "free_tier_ineligible"
  | "rate_limited"
  | "quota_exhausted"
  | "auth"
  | "model_unavailable"
  | "invalid_output"
  | "aborted"
  | "timeout"
  | "budget_exceeded"
  | "unknown";

/** Categories where trying the next eligible model is safe and sensible. */
export const FALLBACK_CATEGORIES: ReadonlySet<ErrorCategory> = new Set([
  "free_tier_ineligible",
  "rate_limited",
  "model_unavailable",
  "invalid_output",
  "timeout",
]);

type MaybeApiError = {
  name?: string;
  message?: string;
  statusCode?: number;
  status?: number;
  responseBody?: string;
  cause?: unknown;
};

export function categorizeError(err: unknown): ErrorCategory {
  if (!err || typeof err !== "object") return "unknown";
  const e = err as MaybeApiError;
  const name = e.name ?? "";
  const msg = `${e.message ?? ""} ${e.responseBody ?? ""}`.toLowerCase();
  const status = e.statusCode ?? e.status;

  if (name === "AbortError" || msg.includes("aborted")) return "aborted";
  if (name.includes("NoObjectGenerated") || name.includes("TypeValidation") || name.includes("JSONParse")) return "invalid_output";
  if (msg.includes("budget_exceeded") || msg.includes("user_budget_exceeded")) return "budget_exceeded";
  if (status === 403 && msg.includes("free tier")) return "free_tier_ineligible";
  if (status === 429) return "rate_limited";
  if (status === 402 || msg.includes("insufficient") || msg.includes("credit")) return "quota_exhausted";
  if (status === 401 || status === 403) return "auth";
  if (status === 404 || (status !== undefined && status >= 500)) return "model_unavailable";
  if (name.includes("Timeout") || msg.includes("timed out") || msg.includes("timeout")) return "timeout";
  if (e.cause) return categorizeError(e.cause);
  return "unknown";
}

/** Plain-language explanation for people, never raw provider payloads. */
export function describeError(cat: ErrorCategory): string {
  switch (cat) {
    case "free_tier_ineligible":
      return "That model is not on the AI Gateway free tier.";
    case "rate_limited":
      return "The model is rate limited right now.";
    case "quota_exhausted":
      return "The AI Gateway credit balance is used up.";
    case "auth":
      return "The AI Gateway key was rejected. The workspace owner needs to check it.";
    case "model_unavailable":
      return "The model is unavailable at the moment.";
    case "invalid_output":
      return "The model returned output that did not match the expected structure.";
    case "aborted":
      return "Stopped.";
    case "timeout":
      return "The model took too long to respond.";
    case "budget_exceeded":
      return "This would go over the workspace's monthly AI budget.";
    default:
      return "Something went wrong while calling the model.";
  }
}
