-- Row Level Security, access helpers and atomic budget functions.
-- Helpers live in a schema that PostgREST does not expose.

create schema if not exists app_private;
grant usage on schema app_private to authenticated;

create or replace function app_private.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create or replace function app_private.is_owner(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create or replace function app_private.has_grant(rtype text, rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sharing_permissions s
    where s.resource_type = rtype and s.resource_id = rid and s.grantee_user_id = (select auth.uid())
  );
$$;

-- Content is readable by its owner, by every member when visibility = 'workspace',
-- or by an explicit grantee. Workspace ownership alone never grants access.
create or replace function app_private.can_read_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = cid and (
      c.owner_id = (select auth.uid())
      or (c.visibility = 'workspace' and app_private.is_member(c.workspace_id))
      or app_private.has_grant('conversation', c.id)
    )
  );
$$;

create or replace function app_private.owns_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = cid and c.owner_id = (select auth.uid()) and app_private.is_member(c.workspace_id)
  );
$$;

create or replace function app_private.can_read_run(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workflow_runs r
    where r.id = rid and app_private.can_read_conversation(r.conversation_id)
  );
$$;

create or replace function app_private.owns_run(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workflow_runs r
    where r.id = rid and r.owner_id = (select auth.uid()) and app_private.is_member(r.workspace_id)
  );
$$;

create or replace function app_private.can_read_prompt(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.prompts p
    where p.id = pid and (
      p.owner_id = (select auth.uid())
      or (p.visibility = 'workspace' and app_private.is_member(p.workspace_id))
      or app_private.has_grant('prompt', p.id)
    )
  );
$$;

create or replace function app_private.owns_prompt(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.prompts p
    where p.id = pid and p.owner_id = (select auth.uid()) and app_private.is_member(p.workspace_id)
  );
$$;

create or replace function app_private.can_read_prompt_version(vid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.prompt_versions v where v.id = vid and app_private.can_read_prompt(v.prompt_id)
  );
$$;

create or replace function app_private.owns_prompt_version(vid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.prompt_versions v where v.id = vid and app_private.owns_prompt(v.prompt_id)
  );
$$;

create or replace function app_private.owns_resource(rtype text, rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case rtype
    when 'prompt' then exists (select 1 from public.prompts where id = rid and owner_id = (select auth.uid()))
    when 'project' then exists (select 1 from public.projects where id = rid and owner_id = (select auth.uid()))
    when 'conversation' then exists (select 1 from public.conversations where id = rid and owner_id = (select auth.uid()))
    else false
  end;
$$;

create or replace function app_private.shares_workspace(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

revoke all on all functions in schema app_private from public;
grant execute on all functions in schema app_private to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere. Tables without a policy for an operation deny it.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or app_private.shares_workspace(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- workspaces (creation happens through the server bootstrap with the service role)
create policy workspaces_select on public.workspaces for select to authenticated
  using (app_private.is_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (app_private.is_owner(id)) with check (app_private.is_owner(id) and open_registration = false);

-- workspace_members: members see the roster; owners remove members (never themselves).
create policy members_select on public.workspace_members for select to authenticated
  using (app_private.is_member(workspace_id));
create policy members_delete on public.workspace_members for delete to authenticated
  using (app_private.is_owner(workspace_id) and user_id <> (select auth.uid()) and role = 'member');

-- invitations: owner only
create policy invitations_select on public.invitations for select to authenticated
  using (app_private.is_owner(workspace_id));
create policy invitations_insert on public.invitations for insert to authenticated
  with check (app_private.is_owner(workspace_id) and invited_by = (select auth.uid()) and accepted_at is null);
create policy invitations_update on public.invitations for update to authenticated
  using (app_private.is_owner(workspace_id)) with check (app_private.is_owner(workspace_id));

-- user_preferences: self only
create policy prefs_all on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- projects / conversations / prompts share the same visibility rule
create policy projects_select on public.projects for select to authenticated
  using (owner_id = (select auth.uid()) or (visibility = 'workspace' and app_private.is_member(workspace_id))
         or app_private.has_grant('project', id));
create policy projects_insert on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy projects_update on public.projects for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy projects_delete on public.projects for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy conversations_select on public.conversations for select to authenticated
  using (app_private.can_read_conversation(id));
create policy conversations_insert on public.conversations for insert to authenticated
  with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy conversations_update on public.conversations for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy conversations_delete on public.conversations for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy prompts_select on public.prompts for select to authenticated
  using (app_private.can_read_prompt(id));
create policy prompts_insert on public.prompts for insert to authenticated
  with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy prompts_update on public.prompts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));
create policy prompts_delete on public.prompts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- messages and attachments follow their conversation
create policy messages_select on public.messages for select to authenticated
  using (app_private.can_read_conversation(conversation_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (app_private.owns_conversation(conversation_id)
              and (author_id is null or author_id = (select auth.uid()))
              and workspace_id = (select c.workspace_id from public.conversations c where c.id = conversation_id));
create policy messages_delete on public.messages for delete to authenticated
  using (app_private.owns_conversation(conversation_id));

create policy attachments_select on public.attachments for select to authenticated
  using (owner_id = (select auth.uid()) or (conversation_id is not null and app_private.can_read_conversation(conversation_id)));
create policy attachments_write on public.attachments for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));

-- workflow
create policy runs_select on public.workflow_runs for select to authenticated
  using (app_private.can_read_conversation(conversation_id));
create policy runs_insert on public.workflow_runs for insert to authenticated
  with check (owner_id = (select auth.uid()) and app_private.owns_conversation(conversation_id));
create policy runs_update on public.workflow_runs for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and app_private.is_member(workspace_id));

do $$
declare t text;
begin
  foreach t in array array['workflow_steps', 'requirements', 'research_sources', 'decisions']
  loop
    execute format('create policy %I_select on public.%I for select to authenticated using (app_private.can_read_run(run_id))', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (app_private.owns_run(run_id) and workspace_id = (select r.workspace_id from public.workflow_runs r where r.id = run_id))', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (app_private.owns_run(run_id)) with check (app_private.owns_run(run_id))', t, t);
  end loop;
end $$;

-- approvals are immutable records written by the run owner
create policy approvals_select on public.approvals for select to authenticated
  using (app_private.can_read_run(run_id));
create policy approvals_insert on public.approvals for insert to authenticated
  with check (user_id = (select auth.uid()) and app_private.owns_run(run_id)
              and exists (select 1 from public.decisions d where d.id = decision_id and d.run_id = approvals.run_id and d.status = 'pending'));

-- prompt versions and reviews follow the prompt
create policy versions_select on public.prompt_versions for select to authenticated
  using (app_private.can_read_prompt(prompt_id));
create policy versions_insert on public.prompt_versions for insert to authenticated
  with check (app_private.owns_prompt(prompt_id));
create policy versions_update on public.prompt_versions for update to authenticated
  using (app_private.owns_prompt(prompt_id)) with check (app_private.owns_prompt(prompt_id));

create policy review_runs_select on public.review_runs for select to authenticated
  using (app_private.can_read_prompt_version(prompt_version_id));
create policy review_runs_insert on public.review_runs for insert to authenticated
  with check (app_private.owns_prompt_version(prompt_version_id));
create policy review_findings_select on public.review_findings for select to authenticated
  using (exists (select 1 from public.review_runs r where r.id = review_run_id and app_private.can_read_prompt_version(r.prompt_version_id)));
create policy review_findings_insert on public.review_findings for insert to authenticated
  with check (exists (select 1 from public.review_runs r where r.id = review_run_id and app_private.owns_prompt_version(r.prompt_version_id)));

create policy eval_runs_select on public.evaluation_runs for select to authenticated
  using (app_private.can_read_prompt_version(prompt_version_id));
create policy eval_runs_insert on public.evaluation_runs for insert to authenticated
  with check (created_by = (select auth.uid()) and app_private.owns_prompt_version(prompt_version_id));
create policy test_results_select on public.test_results for select to authenticated
  using (exists (select 1 from public.evaluation_runs e where e.id = evaluation_run_id and app_private.can_read_prompt_version(e.prompt_version_id)));
create policy test_results_insert on public.test_results for insert to authenticated
  with check (exists (select 1 from public.evaluation_runs e where e.id = evaluation_run_id and e.created_by = (select auth.uid())));

create policy test_cases_select on public.test_cases for select to authenticated
  using (app_private.is_member(workspace_id));
create policy test_cases_write on public.test_cases for all to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()) and app_private.is_member(workspace_id));

-- memory: private by default, team-visible only when the author shares it
create policy memory_select on public.memory_entries for select to authenticated
  using (user_id = (select auth.uid()) or (shared_with_team and app_private.is_member(workspace_id)));
create policy memory_write on public.memory_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and app_private.is_member(workspace_id));

-- model registry and budget: members read, owners change
create policy registry_select on public.model_registry for select to authenticated
  using (app_private.is_member(workspace_id));
create policy registry_write on public.model_registry for all to authenticated
  using (app_private.is_owner(workspace_id)) with check (app_private.is_owner(workspace_id));

create policy budget_select on public.budget_policies for select to authenticated
  using (app_private.is_member(workspace_id));
create policy budget_update on public.budget_policies for update to authenticated
  using (app_private.is_owner(workspace_id)) with check (app_private.is_owner(workspace_id));

-- credential metadata (never the secret itself): owners only
create policy credentials_owner on public.provider_credentials_metadata for all to authenticated
  using (app_private.is_owner(workspace_id)) with check (app_private.is_owner(workspace_id));

-- usage: members see their own, owners see the workspace. Writes go through functions below.
create policy usage_select on public.usage_events for select to authenticated
  using (user_id = (select auth.uid()) or app_private.is_owner(workspace_id));

-- audit: owners read; writes through record_audit()
create policy audit_select on public.audit_events for select to authenticated
  using (app_private.is_owner(workspace_id));

-- sharing
create policy sharing_select on public.sharing_permissions for select to authenticated
  using (grantee_user_id = (select auth.uid()) or granted_by = (select auth.uid()));
create policy sharing_insert on public.sharing_permissions for insert to authenticated
  with check (granted_by = (select auth.uid()) and app_private.owns_resource(resource_type, resource_id)
              and app_private.is_member(workspace_id) and app_private.shares_workspace(grantee_user_id));
create policy sharing_delete on public.sharing_permissions for delete to authenticated
  using (granted_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Budget engine: atomic reservations. Called by the server with the user's session.
-- ---------------------------------------------------------------------------

create or replace function public.reserve_usage(
  p_workspace uuid, p_run uuid, p_model text, p_purpose text, p_key text, p_amount numeric
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_policy public.budget_policies%rowtype;
  v_existing uuid;
  v_ws_spent numeric;
  v_user_spent numeric;
  v_limit numeric;
  v_id uuid;
begin
  if v_uid is null or not app_private.is_member(p_workspace) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if p_amount < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;

  -- Same key while reserved or settled: the call is already accounted for, return it.
  -- A released reservation (failed or cancelled call) is archived so a retry can reserve again.
  select id into v_existing from public.usage_events where idempotency_key = p_key and status <> 'released';
  if v_existing is not null then
    return v_existing;
  end if;
  update public.usage_events set idempotency_key = idempotency_key || ':released:' || id::text
   where idempotency_key = p_key and status = 'released';

  -- Serialise reservations per workspace.
  select * into v_policy from public.budget_policies where workspace_id = p_workspace for update;
  if not found then
    raise exception 'budget_policy_missing' using errcode = 'P0001';
  end if;

  v_limit := case when v_policy.allow_paid then v_policy.monthly_limit_usd
                  else least(v_policy.monthly_limit_usd, v_policy.free_allowance_usd) end;

  select coalesce(sum(case when status = 'settled' then cost_usd else reserved_usd end), 0)
    into v_ws_spent
    from public.usage_events
   where workspace_id = p_workspace and status <> 'released'
     and created_at >= date_trunc('month', now());

  if v_ws_spent + p_amount > v_limit then
    raise exception 'budget_exceeded' using errcode = 'P0001',
      detail = json_build_object('limit', v_limit, 'spent', v_ws_spent, 'requested', p_amount)::text;
  end if;

  if v_policy.per_user_monthly_limit_usd is not null then
    select coalesce(sum(case when status = 'settled' then cost_usd else reserved_usd end), 0)
      into v_user_spent
      from public.usage_events
     where workspace_id = p_workspace and user_id = v_uid and status <> 'released'
       and created_at >= date_trunc('month', now());
    if v_user_spent + p_amount > v_policy.per_user_monthly_limit_usd then
      raise exception 'user_budget_exceeded' using errcode = 'P0001';
    end if;
  end if;

  insert into public.usage_events (workspace_id, user_id, run_id, model_id, purpose, idempotency_key, reserved_usd)
  values (p_workspace, v_uid, p_run, p_model, p_purpose, p_key, p_amount)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.settle_usage(
  p_id uuid, p_cost numeric, p_cost_source text, p_input_tokens integer, p_output_tokens integer,
  p_latency_ms integer, p_request_id text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.usage_events
     set status = 'settled', cost_usd = greatest(p_cost, 0), cost_source = p_cost_source,
         input_tokens = p_input_tokens, output_tokens = p_output_tokens,
         latency_ms = p_latency_ms, provider_request_id = p_request_id, settled_at = now()
   where id = p_id and user_id = (select auth.uid()) and status = 'reserved';
end $$;

create or replace function public.release_usage(p_id uuid, p_error_category text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.usage_events
     set status = 'released', error_category = p_error_category, settled_at = now()
   where id = p_id and user_id = (select auth.uid()) and status = 'reserved';
end $$;

create or replace function public.month_usage(p_workspace uuid)
returns table (limit_usd numeric, spent_usd numeric, reserved_usd numeric, allow_paid boolean)
language sql stable security definer set search_path = '' as $$
  select
    case when b.allow_paid then b.monthly_limit_usd else least(b.monthly_limit_usd, b.free_allowance_usd) end,
    coalesce((select sum(cost_usd) from public.usage_events u where u.workspace_id = p_workspace
              and u.status = 'settled' and u.created_at >= date_trunc('month', now())), 0),
    coalesce((select sum(reserved_usd) from public.usage_events u where u.workspace_id = p_workspace
              and u.status = 'reserved' and u.created_at >= date_trunc('month', now())), 0),
    b.allow_paid
  from public.budget_policies b
  where b.workspace_id = p_workspace and app_private.is_member(p_workspace);
$$;

create or replace function public.record_audit(
  p_workspace uuid, p_action text, p_target_type text, p_target_id text, p_metadata jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_member(p_workspace) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  insert into public.audit_events (workspace_id, actor_id, action, target_type, target_id, metadata)
  values (p_workspace, (select auth.uid()), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
end $$;

revoke all on function public.reserve_usage, public.settle_usage, public.release_usage,
  public.month_usage, public.record_audit from public, anon;
grant execute on function public.reserve_usage, public.settle_usage, public.release_usage,
  public.month_usage, public.record_audit to authenticated;

-- Private storage bucket for attachments (Phase 5 uploads). Paths are <workspace>/<user>/<file>.
-- Guarded so the migration also applies to plain Postgres used in CI.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('attachments', 'attachments', false, 26214400)
    on conflict (id) do nothing;

    execute $p$create policy attachments_owner_read on storage.objects for select to authenticated
      using (bucket_id = 'attachments' and (storage.foldername(name))[2] = (select auth.uid())::text
             and app_private.is_member(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy attachments_owner_write on storage.objects for insert to authenticated
      with check (bucket_id = 'attachments' and (storage.foldername(name))[2] = (select auth.uid())::text
                  and app_private.is_member(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy attachments_owner_delete on storage.objects for delete to authenticated
      using (bucket_id = 'attachments' and (storage.foldername(name))[2] = (select auth.uid())::text)$p$;
  end if;
end $$;
