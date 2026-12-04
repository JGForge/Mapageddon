-- Mapageddon GxG v3.2.1 — Fix 403 Forbidden on campaigns, campaign_members, and challenges
-- Run this entire script in your Supabase SQL Editor.

-- 1. Ensure tables exist with expected columns
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  invite_code text unique not null,
  phase integer not null default 1,
  map_data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campaign_members (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  discord_username text not null,
  discord_avatar text,
  faction_name text default '',
  alliance text default '',
  roles text[] default '{}',
  role text not null default 'player' check (role in ('organizer', 'player')),
  joined_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

alter table public.campaign_members
  add column if not exists roles text[] default '{}';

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

-- 2. Grant schema and table privileges to authenticated & anon roles (missing GRANTs cause 403 even with RLS policies!)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.campaigns to authenticated;
grant select, insert, update, delete on table public.campaign_members to authenticated;
grant select, insert, update, delete on table public.challenges to authenticated;
grant select on table public.campaigns to anon;

-- 3. Enable RLS
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.challenges enable row level security;

-- 4. Drop any conflicting old policies before recreating clean ones
drop policy if exists "Authenticated users can read campaigns" on public.campaigns;
drop policy if exists "Authenticated users can create campaigns" on public.campaigns;
drop policy if exists "Organizers can update their campaigns" on public.campaigns;
drop policy if exists "Organizers can delete their campaigns" on public.campaigns;

drop policy if exists "Authenticated users can read campaign members" on public.campaign_members;
drop policy if exists "Users can join campaigns as themselves" on public.campaign_members;
drop policy if exists "Members can update their own profile or organizers can manage members" on public.campaign_members;

drop policy if exists "Authenticated users can read challenges" on public.challenges;
drop policy if exists "Authenticated users can insert challenges" on public.challenges;
drop policy if exists "Authenticated users can update challenges" on public.challenges;

-- 5. Recreate clean policies on public.campaigns
create policy "Authenticated users can read campaigns"
  on public.campaigns for select
  to authenticated
  using (true);

create policy "Authenticated users can create campaigns"
  on public.campaigns for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Organizers can update their campaigns"
  on public.campaigns for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Organizers can delete their campaigns"
  on public.campaigns for delete
  to authenticated
  using (auth.uid() = owner_id);

-- 6. Recreate clean policies on public.campaign_members
create policy "Authenticated users can read campaign members"
  on public.campaign_members for select
  to authenticated
  using (true);

create policy "Users can join campaigns as themselves"
  on public.campaign_members for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Members can update their own profile or organizers can manage members"
  on public.campaign_members for update
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.owner_id = auth.uid()
    )
  );

-- 7. Recreate clean policies on public.challenges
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
