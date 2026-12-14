# OFFSCRIPT

**Beyond Templates. Built Different.**

OFFSCRIPT turns a rough idea, a single word, or a prompt that isn't working into a precise, traceable master prompt. It reads the request, separates what you said from what it is inferring, asks only the questions that change the result, writes a requirement document you approve, and then writes the prompt against those requirements. Every requirement is pinned in the margin to the line that satisfies it, and the prompt runs through deterministic release checks.

It is an installable PWA for a private, invite-only team of 2–5 people.

## Status

Phases 1 and 2 are built, plus the first slice of Phase 3 (strategy, generation, coverage tracing, release gates). Research, independent cross-model review, the editorial refinement pass and execution testing are **not built yet**. Sessions record those stages as skipped and say so in the output. See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md).

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in values, see docs/API_SETUP.md
# apply supabase/migrations/*.sql to your Supabase project (docs/DATABASE.md)
npm run dev
```

Open http://localhost:3000. With configuration missing you'll see a setup checklist. With it complete, `/setup` lets the owner (the email in `OFFSCRIPT_OWNER_EMAIL`) create the workspace once. Everyone else joins through invitation links from Settings → Team.

## Checks

```bash
npm run typecheck && npm test && npm run test:db && npm run build && npm run test:e2e
```

## Documentation

| Document | What it covers |
| --- | --- |
| [PRODUCT_REQUIREMENTS](docs/PRODUCT_REQUIREMENTS.md) | Product scope and non-negotiables |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | System design and decision records |
| [AGENT_WORKFLOW](docs/AGENT_WORKFLOW.md) | The 19-state workflow, idempotency, approvals |
| [MODEL_ROUTING](docs/MODEL_ROUTING.md) | Registry, router, budget engine, free-tier fallback |
| [PROMPT_ENGINEERING](docs/PROMPT_ENGINEERING.md) | Agent instructions and output contract |
| [QUALITY_FRAMEWORK](docs/QUALITY_FRAMEWORK.md) | Release gates and what is not yet scored |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) | Tokens, type, layout, the manuscript |
| [SECURITY](docs/SECURITY.md) | Threat model and controls |
| [DATABASE](docs/DATABASE.md) | Schema, RLS, migrations |
| [API_SETUP](docs/API_SETUP.md) | Every credential and how to get it |
| [TESTING](docs/TESTING.md) | Test suites and how to run them |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Vercel + Supabase deployment |
| [USER_GUIDE](docs/USER_GUIDE.md) | Using the Studio |
| [IMPLEMENTATION_STATUS](docs/IMPLEMENTATION_STATUS.md) | What works, what doesn't, what's blocked |
