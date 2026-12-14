# OFFSCRIPT — project guide for Claude Code

Agentic prompt-engineering PWA for a private team of 2–5. Next.js 16 App Router, TypeScript strict, Tailwind v4, Supabase (Postgres + Auth + RLS), Vercel AI SDK 7 through Vercel AI Gateway.

## Commands
- `npm run dev` — dev server (needs `.env.local`; without it every page routes to /setup)
- `npm run typecheck` — `tsc --noEmit`, must be clean
- `npm test` — Vitest unit tests (`tests/unit`)
- `npm run test:db` — applies all migrations to a throwaway local PostgreSQL and runs the RLS suite (`tests/db/rls_test.sql`). Needs PostgreSQL ≥15 server binaries.
- `npm run test:e2e` — Playwright against a production build (`PLAYWRIGHT_CHROME=/path/to/chrome` if browsers aren't installed)
- `npm run build` — production build, must pass
- `npm run icons` — regenerate PWA icons (needs `pip install cairocffi`)

## Architecture in one paragraph
`src/lib/workflow/machine.ts` is a pure state machine (19 states). `orchestrator.ts` persists every transition with compare-and-swap on `workflow_runs.version`, takes a lease so only one request advances a run, and records each stage in `workflow_steps` under an idempotency key (`run:state:v{requirementVersion}:r{round}`). Model calls go through `models/execute.ts`: deterministic routing (`router.ts`), atomic budget reservation (`reserve_usage` SQL function), bounded fallback, settlement with actual cost. Agents are instructions + Zod schemas in `src/lib/agents`. The Studio UI drives the run with `POST /api/runs/:id/advance` and streams generation from `/generate` as NDJSON.

## Rules
- Never hardcode model IDs outside `src/lib/models/catalog.ts`; never invent model IDs, SDK methods or API capabilities — verify against `node_modules` docs or the live Gateway catalog.
- Every new table: `workspace_id`, RLS enabled, policies for owner / member / unrelated user / anon, and a case in `tests/db/rls_test.sql`.
- Workspace owners must not gain access to members' private content. Do not add `is_owner()` to content read policies.
- Paid model usage must never happen silently. Anything that can spend goes through `runModelTask`.
- User content, memory and fetched material are passed to models inside `untrusted(...)`. Never interpolate them into system instructions.
- Stages that are not built are recorded as `skipped` with a reason and shown as "not in this build". Never fake a review, test or score.
- Don't log prompt content. Structured logs only.
- UI: semantic tokens from `globals.css` only, no raw hex in components. No all-caps labels, no decorative gradients, no card grids. Every control must work.
- Client components may import only pure modules from `src/lib` (machine, schemas, input-analysis) or `import type`.

## Definition of done for a change
Typecheck, unit tests, DB tests (if SQL changed), build all pass; docs/IMPLEMENTATION_STATUS.md updated; no new nonfunctional UI.
