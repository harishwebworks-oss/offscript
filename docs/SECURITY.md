# Security and privacy

## Controls in place
| Area | Control |
| --- | --- |
| Authentication | Supabase Auth, password or email link. `shouldCreateUser: false` on email links. Disable sign-ups in the Supabase dashboard (DEPLOYMENT.md). |
| Registration | Invite-only. Owner bootstrap once, gated on `OFFSCRIPT_OWNER_EMAIL` and zero existing workspaces. Invitation tokens are 256-bit, shown once, stored as SHA-256, expire in 7 days, single use, revocable. Team capped at 5 including open invitations. |
| Authorisation | RLS on every table; route handlers use the user's session. 51 tests cover owner, member, unrelated user, anonymous. Owners cannot read members' private sessions or memory. Members cannot see credential metadata, edit the registry or budget, invite, or promote themselves. |
| Secrets | Provider keys live only in server environment variables. The database stores credential *metadata* (env var name, status), never the key. `server-only` imports stop server modules reaching the client bundle. |
| Spend | Atomic reservations in SQL, paid usage off by default, explicit confirmation to enable, Gateway key budget recommended. |
| Input validation | Zod on every request body; byte limits (64 KB default, 100 KB for session input); UUID-checked params. |
| Rate limiting | Per-user token bucket per route (best effort, per instance). Spend limits are enforced in the database regardless. |
| Prompt injection | Untrusted material wrapped and labelled; instructions say to report, not follow; fetched content (future) gets the same boundary. Approvals and tool permissions are server-side state, unreachable from model output. |
| XSS | React escaping; no `dangerouslySetInnerHTML` except the static theme script; model output rendered as text, never HTML. CSP with `frame-ancestors 'none'`, `object-src 'none'`, no `unsafe-eval` in production. |
| Headers | CSP, nosniff, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy (mic only for self), no `X-Powered-By`. |
| Service worker | Caches only hashed static assets, icons and the offline page. Never pages or `/api` / `/auth` responses. |
| Memory | Off-switch, view, edit, delete, clear, export. Entries that look like keys, tokens or passwords are refused. Memory is never written automatically. |
| Logging | Structured JSON errors without request bodies or prompt content. |
| Audit | Workspace creation, invitations, membership removal, budget, model and workspace changes, every approval. |
| Storage | Private `attachments` bucket with owner-scoped policies, created by migration (uploads themselves are Phase 5). |

## Known gaps
- Rate limiting is per instance; a shared store (e.g. Upstash) would make it global.
- CSP allows inline scripts because Next.js injects them; nonce-based CSP is a hardening follow-up.
- Data export covers memory; full account export (sessions, prompts) and account deletion are Phase 4.
- URL fetching and file parsing aren't built, so SSRF and file-parsing protections aren't exercised yet; their requirements stand for Phase 5.

## Reporting
Private team product: report issues to the workspace owner.
