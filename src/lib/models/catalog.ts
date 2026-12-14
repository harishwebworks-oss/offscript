/**
 * Seed catalog for the per-workspace model registry.
 *
 * Every model ID and price below was read from the live Vercel AI Gateway catalog on
 * 2026-12-14 (USD per million tokens). The registry in the database is the source of truth at
 * runtime; owners can re-sync it from the Gateway in Settings, which refreshes prices and
 * availability. Nothing here is a permanent model choice.
 *
 * Free-tier eligibility starts as "unverified". The Gateway free tier covers a subset of
 * models and returns 403 for others, so eligibility is learned from real responses and
 * recorded in the registry, never assumed from branding.
 */

export type Capability = "reasoning" | "structured-output" | "tool-use" | "vision" | "file-input" | "web-search";

export type CatalogModel = {
  provider: "anthropic" | "openai" | "google";
  modelId: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  priceInputPerMTok: number;
  priceOutputPerMTok: number;
  capabilities: Capability[];
  inputModalities: string[];
};

export const CATALOG_VERIFIED_AT = "2026-12-14T00:00:00Z";

export const SEED_CATALOG: CatalogModel[] = [
  {
    provider: "anthropic",
    modelId: "anthropic/claude-sonnet-5.5",
    displayName: "Claude Sonnet 5.5",
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    priceInputPerMTok: 2,
    priceOutputPerMTok: 10,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file"],
  },
  {
    provider: "anthropic",
    modelId: "anthropic/claude-haiku-5.5",
    displayName: "Claude Haiku 5.5",
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    // Tiered: $0.10 / $0.50 up to 100k tokens. Requests here stay well below that.
    priceInputPerMTok: 0.1,
    priceOutputPerMTok: 0.5,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file"],
  },
  {
    provider: "openai",
    modelId: "openai/gpt-6-sol",
    displayName: "GPT-6 Sol",
    contextWindow: 1_050_000,
    maxOutputTokens: 128_000,
    priceInputPerMTok: 2,
    priceOutputPerMTok: 10,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file"],
  },
  {
    provider: "openai",
    modelId: "openai/gpt-6-luna",
    displayName: "GPT-6 Luna",
    contextWindow: 1_050_000,
    maxOutputTokens: 128_000,
    priceInputPerMTok: 0.1,
    priceOutputPerMTok: 0.5,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file"],
  },
  {
    provider: "google",
    modelId: "google/gemini-3.6-flash",
    displayName: "Gemini 3.6 Flash",
    contextWindow: 1_000_000,
    maxOutputTokens: 64_000,
    priceInputPerMTok: 0.75,
    priceOutputPerMTok: 3.75,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file", "video"],
  },
  {
    provider: "google",
    modelId: "google/gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash Lite",
    contextWindow: 1_048_576,
    maxOutputTokens: 65_535,
    priceInputPerMTok: 0.1,
    priceOutputPerMTok: 0.4,
    capabilities: ["reasoning", "structured-output", "tool-use", "vision", "file-input", "web-search"],
    inputModalities: ["text", "image", "file"],
  },
];

/** Agent roles the router selects models for. */
export type ModelRole = "intent" | "interview" | "requirements" | "strategy" | "generation";

/**
 * Starting preference order per role. Provisional: these follow the product brief
 * (Claude for prompt writing, efficient models for classification and questioning) and have
 * NOT been benchmarked yet. The benchmark harness in Phase 5 replaces them with measured
 * rankings stored in model_registry.benchmark.
 */
export const ROLE_PREFERENCES: Record<ModelRole, { prefer: string[]; needs: Capability[]; maxOutputTokens: number }> = {
  intent: {
    prefer: ["anthropic/claude-haiku-5.5", "google/gemini-2.5-flash-lite", "openai/gpt-6-luna"],
    needs: ["structured-output"],
    maxOutputTokens: 2_000,
  },
  interview: {
    prefer: ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna", "google/gemini-2.5-flash-lite"],
    needs: ["structured-output"],
    maxOutputTokens: 2_000,
  },
  requirements: {
    prefer: ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna", "google/gemini-3.6-flash"],
    needs: ["structured-output"],
    maxOutputTokens: 4_000,
  },
  strategy: {
    prefer: ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna", "google/gemini-2.5-flash-lite"],
    needs: ["structured-output"],
    maxOutputTokens: 1_500,
  },
  generation: {
    prefer: ["anthropic/claude-sonnet-5.5", "openai/gpt-6-sol", "google/gemini-3.6-flash", "anthropic/claude-haiku-5.5"],
    needs: [],
    maxOutputTokens: 8_000,
  },
};
