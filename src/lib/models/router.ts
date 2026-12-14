import { ROLE_PREFERENCES, type Capability, type ModelRole } from "./catalog";

/** A registry row as the router sees it (mapped from model_registry). */
export type RegistryModel = {
  modelId: string;
  provider: string;
  displayName: string;
  capabilities: string[];
  contextWindow: number;
  maxOutputTokens: number;
  priceInputPerMTok: number;
  priceOutputPerMTok: number;
  freeTierStatus: "unverified" | "eligible" | "ineligible";
  available: boolean;
  enabled: boolean;
  dataPolicyAccepted: boolean;
  rateLimitedUntil: string | null;
};

export type RoutingRequest = {
  role: ModelRole;
  estimatedInputTokens: number;
  /** Workspace marks content confidential: only models whose data terms the owner accepted. */
  confidential: boolean;
  /** When paid usage is off, models known to be outside the free tier are excluded. */
  allowPaid: boolean;
  /** Models already tried in this step (fallback). */
  exclude?: string[];
  now?: Date;
};

export type RoutingDecision = {
  model: RegistryModel | null;
  candidates: string[];
  rejected: { modelId: string; reason: string }[];
  explanation: string;
};

export function estimateCostUsd(m: Pick<RegistryModel, "priceInputPerMTok" | "priceOutputPerMTok">, inTok: number, outTok: number): number {
  return (inTok * m.priceInputPerMTok + outTok * m.priceOutputPerMTok) / 1_000_000;
}

/** Rough token estimate. Deliberately pessimistic so reservations are not undersized. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.2) + 16;
}

/**
 * Deterministic model selection. Same inputs always give the same choice, and every
 * rejection carries a reason the UI can show.
 *
 * Order: hard filters (enabled, available, capabilities, context, data policy, free tier,
 * rate limit) → role preference rank → verified-free before unverified → lower cost → id.
 */
export function routeModel(registry: RegistryModel[], req: RoutingRequest): RoutingDecision {
  const pref = ROLE_PREFERENCES[req.role];
  const now = (req.now ?? new Date()).getTime();
  const rejected: RoutingDecision["rejected"] = [];
  const eligible: RegistryModel[] = [];

  for (const m of registry) {
    const reason = rejectReason(m, pref.needs, pref.maxOutputTokens, req, now);
    if (reason) rejected.push({ modelId: m.modelId, reason });
    else eligible.push(m);
  }

  const rank = (id: string) => {
    const i = pref.prefer.indexOf(id);
    return i < 0 ? pref.prefer.length : i;
  };
  const freeRank = (m: RegistryModel) => (m.freeTierStatus === "eligible" ? 0 : 1);
  const cost = (m: RegistryModel) => estimateCostUsd(m, req.estimatedInputTokens, pref.maxOutputTokens);

  eligible.sort(
    (a, b) =>
      rank(a.modelId) - rank(b.modelId) ||
      freeRank(a) - freeRank(b) ||
      cost(a) - cost(b) ||
      a.modelId.localeCompare(b.modelId),
  );

  const chosen = eligible[0] ?? null;
  const explanation = chosen
    ? `${chosen.displayName} for ${req.role}: ${rank(chosen.modelId) < pref.prefer.length ? `preference #${rank(chosen.modelId) + 1} for this role` : "no preferred model was eligible"}, est. $${cost(chosen).toFixed(4)}${chosen.freeTierStatus === "eligible" ? ", confirmed on the free tier" : ""}.`
    : `No eligible model for ${req.role}. ${rejected.map((r) => `${r.modelId}: ${r.reason}`).join("; ")}.`;

  return { model: chosen, candidates: eligible.map((m) => m.modelId), rejected, explanation };
}

function rejectReason(
  m: RegistryModel,
  needs: Capability[],
  maxOut: number,
  req: RoutingRequest,
  now: number,
): string | null {
  if (req.exclude?.includes(m.modelId)) return "already tried for this step";
  if (!m.enabled) return "disabled by the workspace owner";
  if (!m.available) return "reported unavailable";
  const missing = needs.filter((c) => !m.capabilities.includes(c));
  if (missing.length) return `missing ${missing.join(", ")}`;
  if (req.estimatedInputTokens + maxOut > m.contextWindow) return "context window too small";
  if (req.confidential && !m.dataPolicyAccepted) return "data-handling terms not accepted for confidential work";
  if (!req.allowPaid && m.freeTierStatus === "ineligible") return "outside the free tier and paid usage is off";
  if (m.rateLimitedUntil && Date.parse(m.rateLimitedUntil) > now) return "rate limited";
  return null;
}
