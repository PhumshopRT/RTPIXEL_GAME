-- RADTECH PIXEL Schema v8 · Supabase PostgreSQL (ap-southeast-1 Singapore)
-- Enforces PDPA B.E. 2562 Section 20 (Minor Protection) & Section 26 (Zero Real PHI)
-- Strictly Authoritative Ledger: clients can read own profile & leaderboards via RLS;
-- Coins, Duty Tokens, and Drops are mutated ONLY by Colyseus Service Role transactions!

create table if not exists public.profiles_v8 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  online_handle text not null check (char_length(online_handle) between 2 and 18),
  age_group text not null check (age_group in ('under10', '10to20', 'adult')),
  pdpa_consented boolean not null default false,
  pdpa_consent_at timestamptz,
  quick_chat_only boolean not null default true,
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 500 check (coins >= 0),
  duty_tokens integer not null default 0 check (duty_tokens >= 0),
  spec_id text not null default 'none',
  save_payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.dungeon_ledger (
  run_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles_v8(user_id) on delete cascade,
  dungeon_id text not null,
  grade text not null check (grade in ('S', 'A', 'B', 'C')),
  run_score integer not null check (run_score between 0 and 100),
  coins_granted integer not null check (coins_granted >= 0),
  tokens_granted integer not null check (tokens_granted >= 0),
  verified_server_at timestamptz not null default now()
);

create table if not exists public.moderation_reports (
  report_id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles_v8(user_id) on delete cascade,
  target_handle text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles_v8 enable row level security;
alter table public.dungeon_ledger enable row level security;
alter table public.moderation_reports enable row level security;

create policy "users_read_own_profile" on public.profiles_v8
  for select using (auth.uid() = user_id);

create policy "users_read_own_ledger" on public.dungeon_ledger
  for select using (auth.uid() = user_id);

create policy "users_insert_reports" on public.moderation_reports
  for insert with check (auth.uid() = reporter_id);
