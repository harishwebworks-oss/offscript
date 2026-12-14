-- RLS and budget-engine tests: owner, member, unrelated user and anonymous access.
-- Run by scripts/test-db.sh against a throwaway PostgreSQL cluster.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on

create schema test;
grant usage on schema test to anon, authenticated;
create table test.results (label text, ok boolean, detail text);
grant insert, select on test.results to anon, authenticated;

create function test.eq(actual bigint, expected bigint, label text) returns void language plpgsql as $$
begin
  insert into test.results values (label, actual = expected, format('expected %s got %s', expected, actual));
end $$;

create function test.fails(stmt text, label text, needle text default null) returns void language plpgsql as $$
begin
  begin
    execute stmt;
    insert into test.results values (label, false, 'statement succeeded but should have failed');
  exception when others then
    insert into test.results values (label, needle is null or sqlerrm like '%' || needle || '%', sqlerrm);
  end;
end $$;

create function test.succeeds(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
    insert into test.results values (label, true, 'ok');
  exception when others then
    insert into test.results values (label, false, sqlerrm);
  end;
end $$;

create function test.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
$$;
grant execute on all functions in schema test to anon, authenticated;

-- Fixtures (as superuser, like the server's service role would)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'outsider@example.test');

insert into public.workspaces (id, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'Team', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-000000000002', 'Other', '00000000-0000-0000-0000-0000000000c3');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'member'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c3', 'owner');
insert into public.budget_policies (workspace_id, monthly_limit_usd, free_allowance_usd) values
  ('10000000-0000-0000-0000-000000000001', 1, 0.10),
  ('10000000-0000-0000-0000-000000000002', 5, 5);
insert into public.provider_credentials_metadata (workspace_id, provider, env_var_name, key_hint) values
  ('10000000-0000-0000-0000-000000000001', 'vercel-ai-gateway', 'AI_GATEWAY_API_KEY', 'x9Qa');

select test.eq((select count(*) from public.profiles), 3, 'trigger creates a profile per auth user');
select test.eq((select count(*) from public.user_preferences), 3, 'trigger creates default preferences');

-- ---------------------------------------------------------------- member
select test.login('00000000-0000-0000-0000-0000000000b2');
set role authenticated;

select test.succeeds($$insert into public.conversations (id, workspace_id, owner_id, title) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'private one')$$,
  'member creates private conversation');
select test.succeeds($$insert into public.conversations (id, workspace_id, owner_id, title, visibility) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'shared one', 'workspace')$$,
  'member creates shared conversation');
select test.succeeds($$insert into public.conversations (workspace_id, owner_id, title) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'returning') returning id$$,
  'insert ... returning works (how the app creates sessions)');
delete from public.conversations where title = 'returning';
select test.fails($$insert into public.conversations (workspace_id, owner_id) values
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2')$$,
  'member cannot write into a foreign workspace', 'row-level security');
select test.fails($$insert into public.conversations (workspace_id, owner_id) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')$$,
  'member cannot create content owned by someone else', 'row-level security');

select test.succeeds($$insert into public.workflow_runs (id, workspace_id, conversation_id, owner_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2')$$,
  'member starts a run on own conversation');
select test.succeeds($$insert into public.requirements (run_id, workspace_id, ref, version, section, statement, classification, source) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'R-001', 1, 'objective', 'Build a landing page', 'mandatory', 'user_stated')$$,
  'member writes requirements on own run');
select test.fails($$insert into public.requirements (run_id, workspace_id, ref, version, section, statement, classification, source) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'R-002', 1, 'objective', 'x', 'mandatory', 'user_stated')$$,
  'requirement workspace_id must match its run', 'row-level security');
select test.succeeds($$insert into public.decisions (id, run_id, workspace_id, kind, title, proposal, reason, workflow_version) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'requirements_baseline', 'Approve requirements', 'p', 'r', 1)$$, 'member records a decision');
select test.succeeds($$insert into public.approvals (decision_id, run_id, workspace_id, user_id, verdict, scope, workflow_version) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', 'approved', 'requirements v1', 1)$$, 'run owner approves a pending decision');
select test.fails($$insert into public.approvals (decision_id, run_id, workspace_id, user_id, verdict, scope, workflow_version) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', 'rejected', 'again', 1)$$, 'a decision is approved at most once');
with x as (update public.approvals set verdict = 'rejected' returning 1) select test.eq((select count(*) from x), 0, 'approvals are immutable');

select test.succeeds($$insert into public.memory_entries (workspace_id, user_id, kind, content) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'preference', 'private pref')$$, 'member saves private memory');
select test.succeeds($$insert into public.memory_entries (workspace_id, user_id, kind, content, shared_with_team) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'team_knowledge', 'shared note', true)$$, 'member shares memory');

select test.fails($$insert into public.invitations (workspace_id, email, token_hash, invited_by, expires_at) values
  ('10000000-0000-0000-0000-000000000001', 'x@example.test', repeat('a', 64), '00000000-0000-0000-0000-0000000000b2', now() + interval '1 day')$$,
  'member cannot invite', 'row-level security');
with x as (update public.workspace_members set role = 'owner' where user_id = '00000000-0000-0000-0000-0000000000b2' returning 1) select test.eq((select count(*) from x), 0, 'member cannot promote themselves');
with x as (update public.workspaces set name = 'pwned' returning 1) select test.eq((select count(*) from x), 0, 'member cannot rename workspace');
select test.eq((select count(*) from public.provider_credentials_metadata), 0, 'member cannot see credential metadata');
select test.eq((select count(*) from public.workspace_members), 2, 'member sees own team roster only');
select test.fails($$insert into public.model_registry (workspace_id, provider, model_id, display_name, context_window, max_output_tokens,
  price_input_per_mtok, price_output_per_mtok, last_verified_at) values
  ('10000000-0000-0000-0000-000000000001', 'x', 'x/y', 'y', 1, 1, 0, 0, now())$$, 'member cannot edit model registry', 'row-level security');
select test.fails($$insert into public.usage_events (workspace_id, user_id, model_id, purpose, idempotency_key, reserved_usd) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'a/b', 'x', 'k0', 0)$$,
  'usage cannot be written directly', 'row-level security');

-- Budget engine: effective limit is the free allowance (0.10) because paid usage is off.
select test.succeeds($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'intent', 'k1', 0.06)$$, 'reserve within budget');
select test.eq((select count(*) from public.usage_events where idempotency_key = 'k1'), 1, 'reservation recorded');
select test.succeeds($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'intent', 'k1', 0.06)$$, 'same idempotency key is reused');
select test.eq((select count(*) from public.usage_events), 1, 'idempotent reservation does not double count');
select test.fails($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'gen', 'k2', 0.05)$$,
  'reservation beyond free allowance is refused', 'budget_exceeded');
select public.release_usage((select id from public.usage_events where idempotency_key = 'k1'), 'test');
select test.succeeds($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'gen', 'k3', 0.05)$$, 'released reservation frees budget');
select test.succeeds($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'intent', 'k1', 0.01)$$, 'retry after release can reserve the same key');
select test.eq((select count(*) from public.usage_events where idempotency_key = 'k1' and status = 'reserved'), 1, 'retry creates a fresh reservation');
select public.release_usage((select id from public.usage_events where idempotency_key = 'k1' and status = 'reserved'), 'test');
select public.settle_usage((select id from public.usage_events where idempotency_key = 'k3'), 0.01, 'gateway', 100, 50, 900, 'req_1');
select test.eq((select count(*) from public.usage_events where status = 'settled' and cost_usd = 0.01), 1, 'settlement records actual cost');
select test.fails($$select public.reserve_usage('10000000-0000-0000-0000-000000000002', null, 'a/b', 'x', 'k4', 0.01)$$,
  'cannot reserve against a foreign workspace', 'not_a_member');
reset role;

-- ---------------------------------------------------------------- owner
select test.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select test.eq((select count(*) from public.conversations), 1, 'owner sees only the shared conversation, not private ones');
select test.eq((select count(*) from public.requirements), 0, 'owner cannot read requirements of a private session');
select test.eq((select count(*) from public.memory_entries), 1, 'owner sees only shared memory');
select test.eq((select count(*) from public.provider_credentials_metadata), 1, 'owner sees credential metadata');
select test.eq((select count(*) from public.usage_events), 3, 'owner sees workspace usage');
select test.succeeds($$insert into public.invitations (workspace_id, email, token_hash, invited_by, expires_at) values
  ('10000000-0000-0000-0000-000000000001', 'new@example.test', repeat('b', 64), '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days')$$,
  'owner invites');
select test.fails($$insert into public.approvals (decision_id, run_id, workspace_id, user_id, verdict, scope, workflow_version) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000a1', 'approved', 'x', 1)$$, 'owner cannot approve on a member''s run', 'row-level security');
with x as (delete from public.workspace_members where user_id = '00000000-0000-0000-0000-0000000000a1' returning 1) select test.eq((select count(*) from x), 0, 'owner cannot remove themselves');
select test.fails('update public.workspaces set open_registration = true', 'open registration cannot be enabled from the client', 'row-level security');
reset role;

-- ---------------------------------------------------------------- unrelated user
select test.login('00000000-0000-0000-0000-0000000000c3');
set role authenticated;
select test.eq((select count(*) from public.conversations), 0, 'outsider sees no conversations');
select test.eq((select count(*) from public.workspaces), 1, 'outsider sees only their own workspace');
select test.eq((select count(*) from public.workspace_members where workspace_id = '10000000-0000-0000-0000-000000000001'), 0, 'outsider cannot list the team');
select test.eq((select count(*) from public.usage_events), 0, 'outsider sees no usage');
select test.eq((select count(*) from public.profiles), 1, 'outsider sees only their own profile');
select test.eq((select count(*) from public.memory_entries), 0, 'outsider sees no memory');
select test.eq((select count(*) from public.invitations), 0, 'outsider sees no invitations');
reset role;

-- ---------------------------------------------------------------- anonymous
select set_config('request.jwt.claims', '', false);
set role anon;
select test.fails('select count(*) from public.conversations', 'anonymous cannot read conversations', 'permission denied');
select test.fails('select count(*) from public.workspaces', 'anonymous cannot read workspaces', 'permission denied');
select test.fails($$select public.reserve_usage('10000000-0000-0000-0000-000000000001', null, 'a/b', 'x', 'k9', 0)$$, 'anonymous cannot reserve budget', 'permission denied');
reset role;

-- Report
\pset tuples_only off
\pset format aligned
select ok, label, detail from test.results order by ok, label;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from test.results \gset
\echo :passed passed, :failed failed
select case when :failed > 0 then 1/0 end;
