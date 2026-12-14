# Implementation status

Last updated: 2026-12-14. Scope agreed for this build: **Phase 1 + Phase 2 working end to end**, plus the first slice of Phase 3 so a session can finish with a real prompt.

Legend: **Built** = implemented and tested here · **Built, unverified live** = implemented and tested in isolation, but not yet run against real Supabase/Gateway credentials · **Not built**.

## Blocked by external setup (needs you)
| Item | Why | What unblocks it |
| --- | --- | --- |
| Live Supabase project | The Harishwebworks org is at its limit of 2 active free projects | Pause one project or upgrade, then apply the migrations |
| GitHub repository | No GitHub write access from this session | Create an empty `harishwebworks-oss/offscript` repo and connect it |
| AI Gateway key | Not created | Create a key with a $5 monthly budget |
| Live end-to-end run | Needs all three above | Everything below marked "unverified live" gets verified then |

## Phase 1: Foundation
| Feature | Status |
| --- | --- |
| Next.js 16 App Router, TypeScript strict, Tailwind v4 | Built |
| Custom design system (tokens, type, components, light/dark, reduced motion) | Built |
| Database schema: all 29 tables, constraints, indexes | Built (tested on PostgreSQL 16) |
| RLS on every table + storage policies | Built (51 DB tests) |
| Supabase Auth: password + email link, session refresh in proxy | Built, unverified live |
| Invite-only: owner bootstrap, invitation links, accept, revoke, remove member, 5-person cap | Built, unverified live |
| PWA: manifest, icons, standalone, service worker, offline page, update prompt, online/offline indicator, draft recovery | Built (e2e) |
| CLAUDE.md, README, .env.example, all docs | Built |

## Phase 2: Core intelligence
| Feature | Status |
| --- | --- |
| Persistent 19-state workflow with checkpoints, resume, CAS + lease, idempotent steps | Built (unit-tested machine; orchestrator unverified live) |
| Model registry (per workspace, seeded from verified Gateway IDs/prices) + owner sync | Built, unverified live |
| Deterministic, explainable router | Built (unit-tested) |
| Budget engine: atomic reservations, per-person limits, settlement, release, free-allowance cap, paid off by default | Built (DB-tested) |
| Free-tier fallback with 403 learning, rate-limit windows, bounded 3-model fallback, pause when none remain | Built (router/categories unit-tested; live behaviour unverified) |
| Input analysis incl. Tamil / Tanglish detection | Built (unit-tested) |
| Intent analysis (stated vs inferred) | Built, unverified live |
| Adaptive requirement interview (2–4 questions, options, skip, delegate, edit with invalidation) | Built, unverified live |
| Requirement document with stable IDs and classifications | Built, unverified live |
| Approval gates with immutable, audited records | Built (DB-tested) |
| Streaming responses and request cancellation | Built, unverified live |

## Phase 3: Professional prompt engineering
| Feature | Status |
| --- | --- |
| Prompt strategy (technique selection, sections) | Built, unverified live |
| Master prompt generation (streamed) | Built, unverified live |
| Requirement coverage trace + execution strategy | Built, unverified live |
| Deterministic release gates, generic-language check | Built (unit-tested) |
| Output contract: title, summary, prompt, strategy, checks, testing status; copy + txt/md/json export | Built |
| Research agent with source storage | **Not built** (stage recorded as skipped; table exists) |
| Independent reviewers A/B/C on distinct model families | **Not built** (stage recorded as skipped; tables exist) |
| Review reconciliation | **Not built** |
| Model-based anti-slop refinement loop | **Not built** (deterministic phrase check only) |
| Professional Quality Index score | **Not built**, deliberately not displayed until calibrated |

## Phase 4: Persistent knowledge
| Feature | Status |
| --- | --- |
| Memory: on/off, view, add, edit, delete, clear, export, team sharing, secret rejection | Built, unverified live |
| Relevant memory retrieval in sessions | Built (keyword ranking; unit-tested) |
| Prompt library list + search by title | Built, unverified live |
| Favourites, tags, archive, collections | **Not built** (columns exist) |
| Version history compare / restore | **Not built** (versions are stored; stale marking works) |
| Sharing UI (visibility, grants) | **Not built** (schema + RLS done) |
| Temporary conversations | **Not built** (column exists) |
| Full account export and deletion | **Not built** |

## Phase 5: Multimodal and evaluation
Files, URL analysis (with SSRF protection), voice input, evaluation lab, execution testing, 100-case benchmark: **Not built**. No UI controls for them are shown.

## Phase 6: Production hardening
| Feature | Status |
| --- | --- |
| Security headers, CSP, input limits, rate limiting (per instance) | Built |
| Structured error logs without prompt content | Built |
| Cross-device testing | Desktop and mobile viewports in e2e + screenshot review; real devices not tested |
| Global rate limiting, nonce CSP, analytics dashboard, provider health monitor | **Not built** |
| Deployment | **Not done**: needs approval and the blockers above |

## Definition of done (spec §30): current standing
Met in code but awaiting live verification: secure sign-in, private invitations, requirements persistence, approvals, model routing via real providers, free-tier fallback, prompts reflecting requirements, export/copy, tenant isolation tests (pass on Postgres), production build.
Not met yet: file/URL/voice inputs, verifiable research references, independent reviews, anti-slop refinement, execution tests, version history UI, real-device testing.
