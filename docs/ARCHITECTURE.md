# Architecture

```
Browser (PWA)
  Studio UI ──POST /api/sessions──────────────► create conversation + workflow_run
           ──POST /api/runs/:id/advance───────► orchestrator: run automatic stages until
           │                                     it needs answers, approval, or streaming
           ──POST /api/runs/:id/generate──────► NDJSON stream of the master prompt
           ──POST /answers, /decisions, /control
           ◄─GET /api/sessions/:id (snapshot, polled while working)

Server (Next.js route handlers, Node runtime)
  orchestrator.ts ─ machine.ts (pure transitions)
        │         ─ runModelTask ─ router.ts (deterministic)
        │                        ─ reserve_usage / settle_usage / release_usage (SQL)
        │                        ─ AI SDK generateText/streamText ─► Vercel AI Gateway
        ▼
  Supabase Postgres (RLS on every table) + Auth (invite-only)
```

## Key decisions

**ADR-1 Next.js App Router + route handlers, no separate backend.** One deployable unit, streaming support, and server-only modules keep secrets out of the client. Alternative considered: Supabase Edge Functions for the orchestrator. Rejected for now: harder to share types and test locally.

**ADR-2 Vercel AI Gateway as the single provider path.** One key reaches Anthropic, OpenAI and Google; the Gateway reports per-request cost; its free tier gives $5/month. Direct provider adapters are optional and not built: they would need separate free-tier and data-policy handling.

**ADR-3 User-scoped database access by default.** Route handlers use the signed-in user's Supabase session, so RLS is the authorisation layer. The service role is used in exactly three places (owner bootstrap, invitation acceptance, registry observations), each with its own checks.

**ADR-4 Optimistic concurrency + lease on workflow runs.** `version` CAS on every transition and a short `lease_until` prevent double advancement from two tabs or retries. Step idempotency keys prevent repeated model calls; usage idempotency keys prevent double billing.

**ADR-5 Requirement versions instead of mutation.** Editing an answer bumps `requirement_version`; old requirements are `superseded`, old steps `invalidated`, old prompt versions `stale`. Nothing built on old requirements is reused.

**ADR-6 Deterministic stages stay deterministic.** Input analysis and release gates are code. They're free, instant, reproducible and testable, and they can't be talked into passing.

**ADR-7 No mocked production paths.** When something isn't built, the workflow records the stage as skipped with a reason that reaches the person and the exports.

**ADR-8 Typed Supabase client deferred.** Rows are validated with Zod at the boundary (`src/lib/db/rows.ts`) instead of generated types, until the schema settles. Generate types with `supabase gen types` once the project exists.

## Module map
| Path | Responsibility |
| --- | --- |
| `src/lib/workflow/machine.ts` | States, stage metadata, transitions |
| `src/lib/workflow/orchestrator.ts` | Persistence, leases, stage handlers, answers, decisions |
| `src/lib/workflow/snapshot.ts` | Everything the Studio needs for one session |
| `src/lib/models/*` | Catalog, router, error taxonomy, execution with budget |
| `src/lib/agents/*` | Instructions, schemas, input analysis, release gates |
| `src/app/api/*` | HTTP surface, Zod-validated |
| `src/components/studio/*` | Studio UI |
| `supabase/migrations` | Schema, RLS, budget functions |
