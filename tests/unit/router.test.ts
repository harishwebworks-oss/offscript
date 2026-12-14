import { describe, expect, it } from "vitest";
import { SEED_CATALOG } from "@/lib/models/catalog";
import { estimateCostUsd, estimateTokens, routeModel, type RegistryModel } from "@/lib/models/router";
import { categorizeError, FALLBACK_CATEGORIES } from "@/lib/models/errors";

const registry = (): RegistryModel[] =>
  SEED_CATALOG.map((m) => ({
    modelId: m.modelId,
    provider: m.provider,
    displayName: m.displayName,
    capabilities: m.capabilities,
    contextWindow: m.contextWindow,
    maxOutputTokens: m.maxOutputTokens,
    priceInputPerMTok: m.priceInputPerMTok,
    priceOutputPerMTok: m.priceOutputPerMTok,
    freeTierStatus: "unverified",
    available: true,
    enabled: true,
    dataPolicyAccepted: true,
    rateLimitedUntil: null,
  }));

const base = { estimatedInputTokens: 2000, confidential: false, allowPaid: false };

describe("model router", () => {
  it("is deterministic", () => {
    const a = routeModel(registry(), { ...base, role: "generation" });
    const b = routeModel(registry(), { ...base, role: "generation" });
    expect(a.model?.modelId).toBe(b.model?.modelId);
    expect(a.candidates).toEqual(b.candidates);
  });

  it("prefers Claude for prompt writing and an efficient model for intent", () => {
    expect(routeModel(registry(), { ...base, role: "generation" }).model?.modelId).toBe("anthropic/claude-sonnet-5.5");
    expect(routeModel(registry(), { ...base, role: "intent" }).model?.modelId).toBe("anthropic/claude-haiku-5.5");
  });

  it("skips models known to be outside the free tier when paid usage is off", () => {
    const r = registry();
    r.find((m) => m.modelId === "anthropic/claude-sonnet-5.5")!.freeTierStatus = "ineligible";
    const d = routeModel(r, { ...base, role: "generation" });
    expect(d.model?.modelId).toBe("openai/gpt-6-sol");
    expect(d.rejected.find((x) => x.modelId === "anthropic/claude-sonnet-5.5")?.reason).toMatch(/free tier/);
    expect(routeModel(r, { ...base, allowPaid: true, role: "generation" }).model?.modelId).toBe("anthropic/claude-sonnet-5.5");
  });

  it("respects confidential data terms", () => {
    const r = registry().map((m) => ({ ...m, dataPolicyAccepted: m.provider === "google" }));
    const d = routeModel(r, { ...base, confidential: true, role: "generation" });
    expect(d.model?.provider).toBe("google");
  });

  it("falls back past excluded and rate-limited models and explains an empty result", () => {
    const r = registry();
    const now = new Date("2026-12-14T10:00:00Z");
    r.forEach((m) => (m.rateLimitedUntil = "2026-12-14T10:05:00Z"));
    const d = routeModel(r, { ...base, role: "intent", now });
    expect(d.model).toBeNull();
    expect(d.explanation).toMatch(/No eligible model/);
    const e = routeModel(registry(), { ...base, role: "intent", exclude: ["anthropic/claude-haiku-5.5"] });
    expect(e.model?.modelId).toBe("google/gemini-2.5-flash-lite");
  });

  it("requires structured output for structured roles", () => {
    const r = registry().map((m) => ({ ...m, capabilities: m.capabilities.filter((c) => c !== "structured-output") }));
    expect(routeModel(r, { ...base, role: "requirements" }).model).toBeNull();
    expect(routeModel(r, { ...base, role: "generation" }).model).not.toBeNull();
  });

  it("estimates cost from per-million pricing", () => {
    expect(estimateCostUsd({ priceInputPerMTok: 2, priceOutputPerMTok: 10 }, 1_000_000, 100_000)).toBeCloseTo(3);
    expect(estimateTokens("a".repeat(320))).toBeGreaterThanOrEqual(100);
  });
});

describe("error categories", () => {
  it("maps gateway responses to fallback decisions", () => {
    expect(categorizeError({ statusCode: 403, message: "Model is not available on the free tier" })).toBe("free_tier_ineligible");
    expect(categorizeError({ statusCode: 429, message: "slow down" })).toBe("rate_limited");
    expect(categorizeError({ statusCode: 401, message: "bad key" })).toBe("auth");
    expect(categorizeError({ statusCode: 402, message: "insufficient credits" })).toBe("quota_exhausted");
    expect(categorizeError({ statusCode: 503, message: "down" })).toBe("model_unavailable");
    expect(categorizeError({ name: "AI_NoObjectGeneratedError", message: "x" })).toBe("invalid_output");
    expect(FALLBACK_CATEGORIES.has("auth")).toBe(false);
    expect(FALLBACK_CATEGORIES.has("quota_exhausted")).toBe(false);
    expect(FALLBACK_CATEGORIES.has("free_tier_ineligible")).toBe(true);
  });
});
