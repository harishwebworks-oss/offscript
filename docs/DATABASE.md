# Database

Migrations: `supabase/migrations/`.

1. `20261214000100_core_schema.sql`: all 29 tables, constraints, indexes, `updated_at` triggers, profile and preference creation on sign-up.
2. `20261214000200_rls_and_functions.sql`: `app_private` helper functions, RLS policies, budget functions (`reserve_usage`, `settle_usage`, `release_usage`, `month_usage`), `record_audit`, and the private attachments bucket.

## Tables
profiles, workspaces, workspace_members, invitations, user_preferences, projects, conversations, messages, attachments, workflow_runs, workflow_steps, requirements, research_sources, decisions, approvals, prompts, prompt_versions, review_runs, review_findings, evaluation_runs, test_cases, test_results, memory_entries, model_registry, provider_credentials_metadata, usage_events, budget_policies, audit_events, sharing_permissions.

Every tenant row has `workspace_id`. Personal content also has `owner_id` and `visibility` (`private` | `workspace`) and can be shared individually through `sharing_permissions`.

## Access model
| Content | Owner of the row | Other members | Workspace owner | Outsider / anon |
| --- | --- | --- | --- | --- |
| Conversations, runs, requirements, decisions, prompts | full | read if visibility = workspace or granted | same as members | none |
| Memory | full | read if shared | same as members | none |
| Invitations, credential metadata, audit | — | none | read/write | none |
| Model registry, budget | — | read | read/write | none |
| Usage | own rows | own rows | all rows | none |

## Applying
Supabase dashboard → SQL editor: run each file in order. Or with the Supabase CLI linked to the project: `supabase db push`. Then confirm with the security advisor (Database → Advisors).

## Testing
`npm run test:db` creates a throwaway PostgreSQL cluster, applies a minimal Supabase stand-in (`tests/db/supabase_stub.sql`: roles, `auth.users`, `auth.uid()`), the migrations, then `tests/db/rls_test.sql`. Last run: **51 passed, 0 failed**.

## Vector search
Not added. Memory retrieval is keyword-ranked, which is enough for small personal stores. Add `pgvector` when memory or library search needs semantic recall (Phase 4), with deletion propagating to embeddings.
