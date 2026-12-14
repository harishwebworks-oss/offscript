# Model routing and budget

## Registry
Per-workspace `model_registry`, seeded from `src/lib/models/catalog.ts`. Each row: provider, model ID, capabilities, context and output limits, modalities, structured-output and tool support, per-million prices, free-tier status, availability, enabled flag, data-policy acceptance, rate-limit window, benchmark JSON (empty until Phase 5), latency, privacy notes, last verification time.

Seed models (IDs and prices read from the live Gateway catalog on 2026-12-14):

| Model | In / out per M tokens | Roles that prefer it |
| --- | --- | --- |
| anthropic/claude-sonnet-5.5 | $2 / $10 | generation |
| anthropic/claude-haiku-5.5 | $0.10 / $0.50 | intent, interview, requirements, strategy, coverage trace |
| openai/gpt-6-sol | $2 / $10 | generation fallback |
| openai/gpt-6-luna | $0.10 / $0.50 | structured fallback |
| google/gemini-3.6-flash | $0.75 / $3.75 | generation / requirements fallback |
| google/gemini-2.5-flash-lite | $0.10 / $0.40 | intent / interview fallback |

Owners re-verify prices and availability with Settings → Models → "Check prices and availability" (calls `gateway.getAvailableModels()` and `gateway.getCredits()`).

**These preferences are provisional and unbenchmarked.** They follow the brief (Claude for prompt writing, efficient models for classification). Phase 5's benchmark replaces them with measured rankings.

## Router (deterministic)
Hard filters: excluded for this step, disabled, unavailable, missing capability, context too small, confidential workspace without accepted data terms, known outside the free tier while paid usage is off, rate limited. Then sort by role preference, verified-free first, lower estimated cost, model ID. Every rejection has a reason, shown in the session's Models tab.

## Free-tier detection
The Gateway free tier covers a subset of models and returns 403 for others. Status starts `unverified`. A 403 mentioning the free tier marks the model `ineligible` and falls back. A success while paid usage is off marks it `eligible` (the owner has declared the team is on the free tier by leaving paid usage off).

**Important:** the Gateway bills whatever credit the Vercel team has. The app cannot see whether credit is free or purchased. Free-tier-first is enforced by (1) `allow_paid=false` by default, (2) the effective limit being the lower of the monthly limit and the free allowance ($5), and (3) your Gateway key's own budget, which you should set to $5/month when creating it.

## Budget engine
- `reserve_usage(workspace, run, model, purpose, key, amount)` locks the workspace's policy row, sums settled cost plus open reservations for the month, and refuses beyond the effective limit or the per-person limit. Idempotent per key.
- Reservation = estimated input tokens × input price + the role's max output tokens × output price (pessimistic).
- `settle_usage` records actual cost (Gateway-reported when available, else computed from token usage), tokens, latency and request ID.
- `release_usage` on failure or cancellation.
- Paid usage requires an explicit confirmation flag in the API and a confirmation step in the UI.

## Fallback
Up to 3 models per step. Fallback categories: free-tier ineligible, rate limited, model unavailable, invalid structured output, timeout. Not fallback: auth failure, empty credit (both pause), budget exceeded (pause), cancelled. A streamed generation that fails after text reached the person does not switch models silently; it stops and offers a retry.

The Gateway's own cross-model fallback (`providerOptions.gateway.models`) is deliberately not used, so every model that runs is chosen and recorded by OFFSCRIPT.
