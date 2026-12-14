-- INSERT ... RETURNING checks the SELECT policy against the new row. A STABLE
-- helper that re-queries the same table cannot see that row yet, so the insert
-- failed with "new row violates row-level security policy". Evaluate the rule
-- on the row's own columns instead.
drop policy if exists conversations_select on public.conversations;
create policy conversations_select on public.conversations for select to authenticated
  using (owner_id = (select auth.uid())
         or (visibility = 'workspace' and app_private.is_member(workspace_id))
         or app_private.has_grant('conversation', id));

drop policy if exists prompts_select on public.prompts;
create policy prompts_select on public.prompts for select to authenticated
  using (owner_id = (select auth.uid())
         or (visibility = 'workspace' and app_private.is_member(workspace_id))
         or app_private.has_grant('prompt', id));
