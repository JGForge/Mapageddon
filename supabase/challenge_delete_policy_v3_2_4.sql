-- Mapageddon GxG v3.2.4 — Allow DELETE on public.challenges for authenticated users / organizers
grant delete on table public.challenges to authenticated;

drop policy if exists "Authenticated users can delete challenges" on public.challenges;
create policy "Authenticated users can delete challenges"
  on public.challenges for delete
  to authenticated
  using (
    auth.uid() = attacker_user_id
    or exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.owner_id = auth.uid()
    )
  );
