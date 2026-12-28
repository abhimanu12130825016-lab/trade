-- =============================================================================
-- EdgeTerminal — Supabase PostgreSQL Schema & Row Level Security Migration
-- Run this script once in the Supabase SQL Editor.
-- =============================================================================

create extension if not exists "pgcrypto";

-- Enums -----------------------------------------------------------------------
do $$ begin
  create type public.asset_class_enum as enum (
    'FOREX', 'METALS', 'CRYPTO', 'INDICES', 'STOCKS', 'FUTURES'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.trade_direction_enum as enum ('LONG', 'SHORT');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.trade_status_enum as enum ('OPEN', 'CLOSED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.trade_outcome_enum as enum ('WIN', 'LOSS', 'BE');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.rule_category_enum as enum (
    'PRE_MARKET', 'ENTRY', 'RISK', 'EXIT_PSYCHOLOGY'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.rule_check_status_enum as enum (
    'FOLLOWED', 'BROKEN', 'SKIPPED'
  );
exception when duplicate_object then null; end $$;

-- 1. Profiles (1:1 with auth.users) -------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Trader',
  starting_balance numeric not null default 10000 check (starting_balance > 0),
  base_currency text not null default 'USD' check (base_currency in ('USD', 'INR', 'EUR', 'GBP')),
  default_risk_pct numeric not null default 1 check (default_risk_pct > 0 and default_risk_pct <= 100),
  be_tolerance_usd numeric not null default 2 check (be_tolerance_usd >= 0),
  include_be_in_winrate boolean not null default false,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

-- Auto-create profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'Trader')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Trades -------------------------------------------------------------------
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  instrument text not null,
  asset_class public.asset_class_enum not null,
  direction public.trade_direction_enum not null,
  entry_price numeric not null,
  stop_loss numeric not null,
  take_profit numeric,
  exit_price numeric,
  exit_legs jsonb not null default '[]'::jsonb,
  quantity numeric not null check (quantity > 0),
  contract_multiplier numeric not null default 1 check (contract_multiplier > 0),
  fees numeric not null default 0 check (fees >= 0),
  initial_risk_usd numeric check (initial_risk_usd is null or initial_risk_usd >= 0),
  net_pnl numeric not null default 0,
  manual_pnl_override numeric,
  status public.trade_status_enum not null default 'CLOSED',
  outcome public.trade_outcome_enum,
  opened_at timestamptz not null,
  closed_at timestamptz,
  session text not null default 'New York',
  setup_tag text not null default '',
  emotion text not null default 'Calm',
  confidence int not null default 3 check (confidence >= 1 and confidence <= 5),
  screenshot_url text,
  notes_entry text not null default '',
  notes_review text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.trades
  add column if not exists exit_legs jsonb not null default '[]'::jsonb;

create index if not exists idx_trades_user_opened on public.trades (user_id, opened_at desc);
create index if not exists idx_trades_user_closed on public.trades (user_id, closed_at desc);
create index if not exists idx_trades_user_instrument on public.trades (user_id, instrument);

-- Auto-update updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_trades_updated_at on public.trades;
create trigger trg_trades_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

-- 3. Rules --------------------------------------------------------------------
create table if not exists public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category public.rule_category_enum not null,
  description text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_rules_user_order on public.rules (user_id, sort_order asc);

-- 4. Trade Rule Checks (per-trade compliance) ---------------------------------
create table if not exists public.trade_rule_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  rule_id uuid not null references public.rules(id) on delete cascade,
  status public.rule_check_status_enum not null,
  unique (trade_id, rule_id)
);

create index if not exists idx_trade_rule_checks_user on public.trade_rule_checks (user_id, trade_id);
create index if not exists idx_trade_rule_checks_rule on public.trade_rule_checks (user_id, rule_id);

-- 5. Daily Rule Checks (standalone discipline checklist) ----------------------
create table if not exists public.daily_rule_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  check_date date not null,
  rule_id uuid not null references public.rules(id) on delete cascade,
  completed boolean not null default false,
  note text,
  unique (user_id, check_date, rule_id)
);

create index if not exists idx_daily_rule_checks_user_date on public.daily_rule_checks (user_id, check_date desc);

-- =============================================================================
-- Row Level Security (RLS) — auth.uid() = user_id (or id on profiles)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.trades enable row level security;
alter table public.rules enable row level security;
alter table public.trade_rule_checks enable row level security;
alter table public.daily_rule_checks enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Trades policies
drop policy if exists "trades_select_own" on public.trades;
create policy "trades_select_own" on public.trades
  for select using (auth.uid() = user_id);

drop policy if exists "trades_insert_own" on public.trades;
create policy "trades_insert_own" on public.trades
  for insert with check (auth.uid() = user_id);

drop policy if exists "trades_update_own" on public.trades;
create policy "trades_update_own" on public.trades
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "trades_delete_own" on public.trades;
create policy "trades_delete_own" on public.trades
  for delete using (auth.uid() = user_id);

-- Rules policies
drop policy if exists "rules_select_own" on public.rules;
create policy "rules_select_own" on public.rules
  for select using (auth.uid() = user_id);

drop policy if exists "rules_insert_own" on public.rules;
create policy "rules_insert_own" on public.rules
  for insert with check (auth.uid() = user_id);

drop policy if exists "rules_update_own" on public.rules;
create policy "rules_update_own" on public.rules
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "rules_delete_own" on public.rules;
create policy "rules_delete_own" on public.rules
  for delete using (auth.uid() = user_id);

-- Trade rule checks policies
drop policy if exists "trade_rule_checks_select_own" on public.trade_rule_checks;
create policy "trade_rule_checks_select_own" on public.trade_rule_checks
  for select using (auth.uid() = user_id);

drop policy if exists "trade_rule_checks_insert_own" on public.trade_rule_checks;
create policy "trade_rule_checks_insert_own" on public.trade_rule_checks
  for insert with check (auth.uid() = user_id);

drop policy if exists "trade_rule_checks_update_own" on public.trade_rule_checks;
create policy "trade_rule_checks_update_own" on public.trade_rule_checks
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "trade_rule_checks_delete_own" on public.trade_rule_checks;
create policy "trade_rule_checks_delete_own" on public.trade_rule_checks
  for delete using (auth.uid() = user_id);

-- Daily rule checks policies
drop policy if exists "daily_rule_checks_select_own" on public.daily_rule_checks;
create policy "daily_rule_checks_select_own" on public.daily_rule_checks
  for select using (auth.uid() = user_id);

drop policy if exists "daily_rule_checks_insert_own" on public.daily_rule_checks;
create policy "daily_rule_checks_insert_own" on public.daily_rule_checks
  for insert with check (auth.uid() = user_id);

drop policy if exists "daily_rule_checks_update_own" on public.daily_rule_checks;
create policy "daily_rule_checks_update_own" on public.daily_rule_checks
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_rule_checks_delete_own" on public.daily_rule_checks;
create policy "daily_rule_checks_delete_own" on public.daily_rule_checks
  for delete using (auth.uid() = user_id);

-- =============================================================================
-- Private Storage Bucket: trade-screenshots (scoped to auth.uid() folder prefix)
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('trade-screenshots', 'trade-screenshots', false)
on conflict (id) do nothing;

drop policy if exists "screenshots_select_own" on storage.objects;
create policy "screenshots_select_own" on storage.objects
  for select using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "screenshots_insert_own" on storage.objects;
create policy "screenshots_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "screenshots_update_own" on storage.objects;
create policy "screenshots_update_own" on storage.objects
  for update using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "screenshots_delete_own" on storage.objects;
create policy "screenshots_delete_own" on storage.objects
  for delete using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
