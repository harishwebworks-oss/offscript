-- OFFSCRIPT core schema
-- Tenancy model: every tenant-owned row carries workspace_id. Personal content additionally
-- carries owner_id and a visibility of 'private' (owner only) or 'workspace' (all members).
-- Workspace owners do NOT gain access to members' private content.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Identity and tenancy
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references auth.users (id) on delete restrict,
  open_registration boolean not null default false,
  confidential boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  role text not null default 'member' check (role in ('member')),
  token_hash text not null unique check (char_length(token_hash) = 64),
  invited_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_workspace_idx on public.invitations (workspace_id);
create unique index invitations_open_email_idx on public.invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  memory_enabled boolean not null default true,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  communication_language text not null default 'auto' check (communication_language in ('auto', 'en', 'ta', 'tanglish')),
  prompt_language text not null default 'en' check (char_length(prompt_language) between 2 and 16),
  share_memory_with_team boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Work content
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  visibility text not null default 'private' check (visibility in ('private', 'workspace')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_ws_owner_idx on public.projects (workspace_id, owner_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null default 'Untitled session' check (char_length(title) <= 160),
  mode text not null default 'studio' check (mode in ('studio', 'optimizer', 'debugger', 'converter')),
  visibility text not null default 'private' check (visibility in ('private', 'workspace')),
  is_temporary boolean not null default false,
  output_language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_ws_owner_idx on public.conversations (workspace_id, owner_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  role text not null check (role in ('user', 'assistant', 'event')),
  kind text not null check (kind in ('input', 'questions', 'answers', 'analysis', 'requirements', 'decision', 'prompt', 'notice', 'error')),
  content text not null default '' check (char_length(content) <= 100000),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 26214400),
  sha256 text not null check (char_length(sha256) = 64),
  status text not null default 'uploaded' check (status in ('uploaded', 'parsed', 'rejected', 'deleted')),
  created_at timestamptz not null default now()
);
create index attachments_conversation_idx on public.attachments (conversation_id);

-- ---------------------------------------------------------------------------
-- Workflow engine
-- ---------------------------------------------------------------------------

create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  conversation_id uuid not null unique references public.conversations (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  state text not null default 'INPUT_RECEIVED' check (state in (
    'INPUT_RECEIVED', 'INPUT_ANALYSIS', 'INTENT_ANALYSIS', 'CONTEXT_RETRIEVAL', 'RESEARCH',
    'REQUIREMENT_INTERVIEW', 'REQUIREMENT_REVIEW', 'AWAITING_USER_APPROVAL', 'PROMPT_STRATEGY',
    'PROMPT_GENERATION', 'INDEPENDENT_REVIEW', 'REVIEW_RECONCILIATION', 'ANTI_SLOP_REFINEMENT',
    'EXECUTION_TESTING', 'FINAL_VALIDATION', 'COMPLETED', 'PAUSED', 'FAILED', 'CANCELLED')),
  resume_state text,
  version integer not null default 0,
  interview_round integer not null default 0,
  requirement_version integer not null default 0,
  status_reason text,
  context jsonb not null default '{}'::jsonb,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index workflow_runs_owner_idx on public.workflow_runs (owner_id, updated_at desc);

create table public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.workflow_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  state text not null,
  status text not null check (status in ('running', 'completed', 'failed', 'skipped', 'invalidated')),
  idempotency_key text not null unique check (char_length(idempotency_key) <= 200),
  requirement_version integer not null default 0,
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  model_id text,
  routing jsonb not null default '{}'::jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index workflow_steps_run_idx on public.workflow_steps (run_id, started_at);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.workflow_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ref text not null check (ref ~ '^R-[0-9]{3}$'),
  version integer not null,
  section text not null check (section in (
    'objective', 'background', 'audience', 'deliverable', 'constraint', 'reference', 'technical',
    'functional', 'non_functional', 'design', 'acceptance', 'assumption', 'out_of_scope', 'unresolved')),
  statement text not null check (char_length(statement) between 1 and 2000),
  classification text not null check (classification in ('mandatory', 'recommended', 'optional', 'assumed', 'unresolved')),
  source text not null check (source in ('user_stated', 'user_answer', 'inferred', 'delegated')),
  status text not null default 'active' check (status in ('active', 'superseded')),
  created_at timestamptz not null default now(),
  unique (run_id, ref, version)
);
create index requirements_run_idx on public.requirements (run_id, version);

create table public.research_sources (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.workflow_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  url text not null check (url ~ '^https?://'),
  publisher text,
  retrieved_at timestamptz not null,
  published_at timestamptz,
  evidence text not null,
  claim text not null,
  limitations text,
  created_at timestamptz not null default now()
);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.workflow_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('requirements_baseline', 'objective_change', 'scope_expansion', 'technology_choice',
    'paid_usage', 'design_direction', 'external_operation', 'other')),
  title text not null,
  proposal text not null,
  reason text not null,
  alternatives jsonb not null default '[]'::jsonb,
  advantages jsonb not null default '[]'::jsonb,
  disadvantages jsonb not null default '[]'::jsonb,
  cost_implication text not null default '',
  recommendation text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'superseded')),
  workflow_version integer not null,
  requirement_version integer not null default 0,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index decisions_run_idx on public.decisions (run_id, status);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.decisions (id) on delete cascade,
  run_id uuid not null references public.workflow_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  verdict text not null check (verdict in ('approved', 'rejected')),
  scope text not null,
  note text not null default '' check (char_length(note) <= 2000),
  workflow_version integer not null,
  created_at timestamptz not null default now(),
  unique (decision_id)
);

-- ---------------------------------------------------------------------------
-- Prompts, versions, reviews and evaluation
-- ---------------------------------------------------------------------------

create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid references public.workflow_runs (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  visibility text not null default 'private' check (visibility in ('private', 'workspace')),
  is_favorite boolean not null default false,
  tags text[] not null default '{}',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prompts_ws_owner_idx on public.prompts (workspace_id, owner_id, updated_at desc);

create table public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references public.prompts (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  version integer not null check (version > 0),
  requirement_version integer not null default 0,
  objective_summary text not null default '',
  body text not null,
  execution_strategy text not null default '',
  requirement_trace jsonb not null default '[]'::jsonb,
  validation jsonb not null default '{}'::jsonb,
  testing_status text not null check (testing_status in (
    'execution_tested', 'partially_execution_tested', 'cross_reviewed_only', 'static_review_only', 'testing_unavailable')),
  release_status text not null default 'draft' check (release_status in ('draft', 'released', 'stale')),
  model_id text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (prompt_id, version)
);

create table public.review_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  prompt_version_id uuid not null references public.prompt_versions (id) on delete cascade,
  reviewer text not null check (reviewer in ('technical', 'intent', 'editorial')),
  model_id text not null,
  independent boolean not null,
  status text not null check (status in ('running', 'completed', 'failed')),
  created_at timestamptz not null default now()
);

create table public.review_findings (
  id uuid primary key default gen_random_uuid(),
  review_run_id uuid not null references public.review_runs (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  finding_ref text not null,
  requirement_ref text,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  evidence text not null,
  explanation text not null,
  suggestion text not null,
  confidence numeric(3, 2) not null check (confidence between 0 and 1),
  resolution text check (resolution in ('accepted', 'rejected', 'deferred')),
  created_at timestamptz not null default now()
);

create table public.evaluation_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  prompt_version_id uuid not null references public.prompt_versions (id) on delete cascade,
  model_id text not null,
  status text not null check (status in ('running', 'completed', 'failed')),
  cost_usd numeric(12, 6) not null default 0,
  runtime_ms integer,
  limitations text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.test_cases (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null,
  domain text not null,
  input text not null,
  criteria jsonb not null default '[]'::jsonb,
  is_benchmark boolean not null default false,
  split text not null default 'dev' check (split in ('dev', 'heldout')),
  created_at timestamptz not null default now()
);

create table public.test_results (
  id uuid primary key default gen_random_uuid(),
  evaluation_run_id uuid not null references public.evaluation_runs (id) on delete cascade,
  test_case_id uuid references public.test_cases (id) on delete set null,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  test_input text not null,
  actual_output text not null,
  passed boolean not null,
  weaknesses text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Memory
-- ---------------------------------------------------------------------------

create table public.memory_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('preference', 'project_context', 'decision', 'team_knowledge')),
  content text not null check (char_length(content) between 1 and 4000),
  source_conversation_id uuid references public.conversations (id) on delete set null,
  shared_with_team boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index memory_entries_user_idx on public.memory_entries (workspace_id, user_id);

-- ---------------------------------------------------------------------------
-- Models, credentials, budget, usage, audit, sharing
-- ---------------------------------------------------------------------------

create table public.model_registry (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  model_id text not null check (model_id ~ '^[a-z0-9-]+/[A-Za-z0-9._:-]+$'),
  display_name text not null,
  capabilities text[] not null default '{}',
  context_window integer not null check (context_window > 0),
  max_output_tokens integer not null check (max_output_tokens > 0),
  input_modalities text[] not null default '{text}',
  structured_output boolean not null default false,
  tool_support boolean not null default false,
  price_input_per_mtok numeric(12, 4) not null check (price_input_per_mtok >= 0),
  price_output_per_mtok numeric(12, 4) not null check (price_output_per_mtok >= 0),
  free_tier_status text not null default 'unverified' check (free_tier_status in ('unverified', 'eligible', 'ineligible')),
  rate_limits text,
  available boolean not null default true,
  enabled boolean not null default true,
  data_policy_accepted boolean not null default false,
  rate_limited_until timestamptz,
  benchmark jsonb not null default '{}'::jsonb,
  avg_latency_ms integer,
  privacy_notes text not null default '',
  last_verified_at timestamptz not null,
  updated_at timestamptz not null default now(),
  unique (workspace_id, model_id)
);

create table public.provider_credentials_metadata (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  env_var_name text not null check (env_var_name ~ '^[A-Z][A-Z0-9_]*$'),
  key_hint text check (key_hint is null or char_length(key_hint) <= 8),
  status text not null default 'unknown' check (status in ('unknown', 'healthy', 'invalid', 'quota_exhausted', 'unreachable')),
  last_checked_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

create table public.budget_policies (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  monthly_limit_usd numeric(10, 4) not null default 5 check (monthly_limit_usd >= 0),
  free_allowance_usd numeric(10, 4) not null default 5 check (free_allowance_usd >= 0),
  per_user_monthly_limit_usd numeric(10, 4) check (per_user_monthly_limit_usd is null or per_user_monthly_limit_usd >= 0),
  allow_paid boolean not null default false,
  finalization_reserve_usd numeric(10, 4) not null default 0.02 check (finalization_reserve_usd >= 0),
  max_interview_rounds integer not null default 3 check (max_interview_rounds between 1 and 6),
  max_refinement_rounds integer not null default 2 check (max_refinement_rounds between 0 and 5),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid references public.workflow_runs (id) on delete set null,
  model_id text not null,
  purpose text not null,
  idempotency_key text not null unique,
  status text not null default 'reserved' check (status in ('reserved', 'settled', 'released')),
  reserved_usd numeric(12, 6) not null check (reserved_usd >= 0),
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  cost_source text check (cost_source in ('gateway', 'registry_estimate')),
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  provider_request_id text,
  error_category text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index usage_events_ws_month_idx on public.usage_events (workspace_id, created_at);
create index usage_events_user_idx on public.usage_events (user_id, created_at);

create table public.audit_events (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_ws_idx on public.audit_events (workspace_id, created_at desc);

create table public.sharing_permissions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  resource_type text not null check (resource_type in ('prompt', 'project', 'conversation')),
  resource_id uuid not null,
  grantee_user_id uuid references auth.users (id) on delete cascade,
  permission text not null default 'read' check (permission in ('read', 'edit')),
  granted_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (resource_type, resource_id, grantee_user_id)
);

-- updated_at maintenance
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','projects','conversations','workflow_runs','prompts',
                           'memory_entries','model_registry','budget_policies','user_preferences']
  loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- New auth users get a profile and default preferences.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
