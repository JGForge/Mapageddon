# Mapageddon GxG v3.2 — One-Click Bot Invite & Auto Role Sync

Upgraded from **v3.1** to support a single shared Mapageddon Discord bot (`Client ID: 1577808246666690631`) that any GM can invite to their server with one click and sync server roles without managing tokens or manually copying IDs.

## 1. Deploy the `discord-guild-roles` Edge Function
Make sure `DISCORD_BOT_TOKEN` is saved in **Supabase → Edge Functions → Secrets**, then deploy `supabase/functions/discord-guild-roles/index.ts` (via Supabase CLI `supabase functions deploy discord-guild-roles` or by pasting `index.ts` into a new `discord-guild-roles` function in the Supabase Dashboard).

## 2. Create the `challenges` Table in Supabase
```sql
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  attacker_user_id uuid not null references auth.users(id) on delete cascade,
  attacker_name text not null,
  attacker_region_id text not null,
  target_region_id text default '',
  origin_hex text not null,
  target_hex text not null,
  defender_user_id uuid references auth.users(id) on delete set null,
  defender_name text default '',
  phase integer not null default 1,
  status text not null default 'OPEN',
  winner_side text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.challenges enable row level security;

create policy "Authenticated users can read challenges"
  on public.challenges for select
  to authenticated
  using (true);

create policy "Authenticated users can insert challenges"
  on public.challenges for insert
  to authenticated
  with check (auth.uid() = attacker_user_id);

create policy "Authenticated users can update challenges"
  on public.challenges for update
  to authenticated
  using (true);
```
