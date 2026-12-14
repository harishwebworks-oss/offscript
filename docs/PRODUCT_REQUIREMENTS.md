# Product requirements

Source brief: the OFFSCRIPT specification (sections 1–31). This file condenses it into the requirements the code is measured against.

## Identity
OFFSCRIPT, "Beyond Templates. Built Different." An agentic prompt-engineering workspace. Initial audience is a private team of 2–5; the schema is multi-workspace so public SaaS can follow without a rewrite.

## Mission
Turn single words, rough ideas, incomplete requirements, existing prompts, documents, URLs and voice into precise, original, execution-ready prompts. Outcome over length.

## Non-negotiables (and where they live)
| Requirement | Enforced by |
| --- | --- |
| Real AI integration | AI SDK 7 + Vercel AI Gateway, `src/lib/models/execute.ts` |
| Adaptive multi-turn requirement gathering | Interview agent sees all prior rounds; `REQUIREMENT_INTERVIEW` loop |
| Automatic model selection | `src/lib/models/router.ts` |
| Mandatory approval for major decisions | `decisions` + `approvals` tables, `AWAITING_USER_APPROVAL` gate |
| Persistent user-controlled memory | `memory_entries`, Settings → Memory |
| Secure private and team workspaces | RLS, 51 database tests |
| Free-tier-first routing, no unauthorized paid usage | `budget_policies.allow_paid=false` default, `reserve_usage` |
| No fabricated citations / fake functionality / misleading scores | Unbuilt stages recorded as skipped; release gates are deterministic and reported as checks, not a score |

## Languages
Conversation in English, Tamil and Tanglish (detected deterministically, answered in the detected or preferred language). Final prompts in English by default; the language is selectable per session.

## Out of scope for this build
See IMPLEMENTATION_STATUS.md. In short: research, independent review, refinement, execution testing, files/URLs/voice, version comparison, analytics dashboard, benchmark suite.
