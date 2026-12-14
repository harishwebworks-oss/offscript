# Testing

| Suite | Command | Covers | Last result |
| --- | --- | --- | --- |
| Unit | `npm test` | State machine, router, error taxonomy, input analysis (incl. Tamil/Tanglish), release gates, memory ranking, injection boundary, invite tokens | 36 passed |
| Database | `npm run test:db` | All migrations on real PostgreSQL; RLS for owner/member/outsider/anon; budget reservations, idempotency, release and retry; immutable approvals | 51 passed |
| End-to-end | `npm run test:e2e` | Production build: setup routing, API guards, manifest and icons, service-worker caching rules, offline page, security headers, specimen hidden in production, on desktop and mobile | 14 passed |
| Types | `npm run typecheck` | strict TS, `noUncheckedIndexedAccess` | clean |
| Build | `npm run build` | production build | passes |

## Not yet covered
- End-to-end flows that need a live Supabase project and Gateway key (sign-in, a full session). Run them once credentials exist: set `.env.local`, then exercise the Studio manually or add specs gated on `E2E_SUPABASE=1`.
- The 100-case prompt benchmark (Phase 5).
- Load and concurrency tests beyond the CAS and lease unit logic.

## Visual review
`node scripts/shoot.mjs <url> <out.png> [width] [height] [dark|light] [fullPage] [scrollSelector]` takes screenshots with Playwright; use it with the dev-only `/dev/specimen/*` routes.
