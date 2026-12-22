-- ============================================================================
-- MarketMind / MarketPulse AI — Supabase Schema (Phase 3)
-- ============================================================================
-- Security model:
--   - Automatic API grants are disabled in this project, so every table has
--     explicit REVOKE ALL followed by least-privilege GRANT statements.
--   - Row Level Security (RLS) is ENABLED on every table.
--   - `anon` has ZERO access to user tables.
--   - `authenticated` users can only access rows where user_id = auth.uid()
--     (or id = auth.uid() on `profiles`).
--   - `paper_trades` allows SELECT, INSERT, DELETE by owning user so
--     "Reset Paper Account" can wipe trades cleanly (no UPDATE).
--   - `prediction_ledger` is append-only and tamper-resistant:
--       * Primary key is (user_id, id) so two users can never collide.
--       * BEFORE INSERT trigger forces created_at = now() so clients cannot
--         backdate predictions.
--       * Users only have SELECT + INSERT (no UPDATE or DELETE).
--       * BEFORE UPDATE OR DELETE trigger blocks mutations, EXCEPT when an
--         auth.users row is being deleted (ON DELETE CASCADE).
--   - `prediction_outcomes` is a separate table: users can only SELECT their
--     own outcomes; only the server (`service_role`) can write them.
--
-- Note: Safe to run once in Supabase SQL Editor. Uses IF NOT EXISTS /
-- CREATE OR REPLACE / DROP POLICY IF EXISTS for idempotency.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Helper trigger functions
-- ----------------------------------------------------------------------------

-- Keep updated_at current on mutable tables
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Prevent clients from backdating prediction_ledger rows
create or replace function public.enforce_prediction_ledger_created_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Unconditionally ignore any client-supplied created_at value.
  new.created_at := now();
  return new;
end;
$$;

-- Block UPDATE and direct DELETE on prediction_ledger, while still allowing
-- ON DELETE CASCADE when the owning auth.users account is deleted.
--
-- How account deletion works:
--   1. Deleting a row from auth.users removes that user row from auth.users
--      first, then fires the internal FK cascade trigger to delete dependent
--      rows in public.prediction_ledger.
--   2. Inside this BEFORE DELETE trigger on prediction_ledger:
--        - For a normal/direct DELETE (including by service_role or SQL Editor
--          while the user still exists): pg_trigger_depth() is 1 AND the row
--          still exists in auth.users -> RAISE EXCEPTION.
--        - For an auth.users account deletion cascade: pg_trigger_depth() > 1
--          AND the owning auth.users row no longer exists -> RETURN OLD so the
--          cascade completes cleanly without breaking account deletion.
create or replace function public.prevent_prediction_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'prediction_ledger is immutable: updates are not allowed';
  end if;

  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 and not exists (
      select 1 from auth.users where id = old.user_id
    ) then
      return old;
    end if;
    raise exception 'prediction_ledger is immutable: deletes are not allowed except during user account deletion';
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete to authenticated
  using (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 2. watchlists (saved NSE tickers per user)
-- ----------------------------------------------------------------------------
create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9^._&-]{1,22}$'),
  created_at timestamptz not null default now(),
  unique (user_id, symbol)
);

create index if not exists idx_watchlists_user_id on public.watchlists(user_id);

alter table public.watchlists enable row level security;

drop policy if exists watchlists_select_own on public.watchlists;
create policy watchlists_select_own on public.watchlists
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists watchlists_insert_own on public.watchlists;
create policy watchlists_insert_own on public.watchlists
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists watchlists_update_own on public.watchlists;
create policy watchlists_update_own on public.watchlists
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists watchlists_delete_own on public.watchlists;
create policy watchlists_delete_own on public.watchlists
  for delete to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. portfolios (Portfolio Lab / imported holdings)
-- ----------------------------------------------------------------------------
create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Default Portfolio' check (char_length(name) between 1 and 80),
  holdings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_portfolios_user_id on public.portfolios(user_id);

drop trigger if exists trg_portfolios_updated_at on public.portfolios;
create trigger trg_portfolios_updated_at
  before update on public.portfolios
  for each row execute function public.set_updated_at();

alter table public.portfolios enable row level security;

drop policy if exists portfolios_select_own on public.portfolios;
create policy portfolios_select_own on public.portfolios
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists portfolios_insert_own on public.portfolios;
create policy portfolios_insert_own on public.portfolios
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists portfolios_update_own on public.portfolios;
create policy portfolios_update_own on public.portfolios
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists portfolios_delete_own on public.portfolios;
create policy portfolios_delete_own on public.portfolios
  for delete to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. paper_accounts (1 primary paper trading account per user)
-- ----------------------------------------------------------------------------
create table if not exists public.paper_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'Primary Paper Account' check (char_length(name) between 1 and 80),
  starting_cash numeric(14,2) not null default 1000000.00 check (starting_cash >= 0),
  cash_balance numeric(14,2) not null default 1000000.00 check (cash_balance >= 0),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_paper_accounts_user_id on public.paper_accounts(user_id);

drop trigger if exists trg_paper_accounts_updated_at on public.paper_accounts;
create trigger trg_paper_accounts_updated_at
  before update on public.paper_accounts
  for each row execute function public.set_updated_at();

alter table public.paper_accounts enable row level security;

drop policy if exists paper_accounts_select_own on public.paper_accounts;
create policy paper_accounts_select_own on public.paper_accounts
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists paper_accounts_insert_own on public.paper_accounts;
create policy paper_accounts_insert_own on public.paper_accounts
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists paper_accounts_update_own on public.paper_accounts;
create policy paper_accounts_update_own on public.paper_accounts
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists paper_accounts_delete_own on public.paper_accounts;
create policy paper_accounts_delete_own on public.paper_accounts
  for delete to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. paper_trades (users can SELECT, INSERT, DELETE own rows for reset)
-- ----------------------------------------------------------------------------
create table if not exists public.paper_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.paper_accounts(id) on delete cascade,
  client_order_id text not null check (char_length(client_order_id) between 1 and 80),
  symbol text not null check (symbol ~ '^[A-Z0-9^._&-]{1,22}$'),
  side text not null check (side in ('BUY', 'SELL')),
  quantity numeric(14,4) not null check (quantity > 0),
  fill_price numeric(14,4) not null check (fill_price > 0),
  fees numeric(12,2) not null default 0 check (fees >= 0),
  slippage_bps numeric(8,2) not null default 0 check (slippage_bps >= 0),
  source text not null default 'demo' check (source in ('live', 'delayed', 'demo')),
  executed_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique (user_id, client_order_id)
);

create index if not exists idx_paper_trades_user_executed
  on public.paper_trades(user_id, executed_at desc);
create index if not exists idx_paper_trades_account_id
  on public.paper_trades(account_id);

alter table public.paper_trades enable row level security;

drop policy if exists paper_trades_select_own on public.paper_trades;
create policy paper_trades_select_own on public.paper_trades
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists paper_trades_insert_own on public.paper_trades;
create policy paper_trades_insert_own on public.paper_trades
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.paper_accounts pa
      where pa.id = account_id and pa.user_id = auth.uid()
    )
  );

-- Allowed so "Reset Paper Account" can delete the user's own trade history.
drop policy if exists paper_trades_delete_own on public.paper_trades;
create policy paper_trades_delete_own on public.paper_trades
  for delete to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. prediction_ledger (immutable, append-only, per-user PK (user_id, id))
-- ----------------------------------------------------------------------------
create table if not exists public.prediction_ledger (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 4 and 80),
  symbol text not null check (symbol ~ '^[A-Z0-9^._&-]{1,22}$'),
  horizon text not null check (horizon in ('1D', '1W', '1M', '3M')),
  price_at_creation numeric(14,4) not null check (price_at_creation > 0),
  direction text not null check (direction in ('Bullish', 'Bearish', 'Neutral')),
  range_low numeric(14,4) not null check (range_low > 0),
  range_high numeric(14,4) not null check (range_high >= range_low),
  stated_confidence numeric(5,2) not null check (stated_confidence >= 1 and stated_confidence <= 100),
  model_id text not null check (char_length(model_id) between 1 and 60),
  entry_hash text not null check (char_length(entry_hash) between 6 and 128),
  source text not null check (source in ('live', 'delayed', 'demo')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_prediction_ledger_user_created
  on public.prediction_ledger(user_id, created_at desc);
create index if not exists idx_prediction_ledger_user_symbol
  on public.prediction_ledger(user_id, symbol);

-- Force server-side created_at so clients cannot backdate predictions.
drop trigger if exists trg_prediction_ledger_force_created_at on public.prediction_ledger;
create trigger trg_prediction_ledger_force_created_at
  before insert on public.prediction_ledger
  for each row execute function public.enforce_prediction_ledger_created_at();

-- Block updates and direct deletes while still allowing auth.users cascade delete.
drop trigger if exists trg_prediction_ledger_immutable on public.prediction_ledger;
create trigger trg_prediction_ledger_immutable
  before update or delete on public.prediction_ledger
  for each row execute function public.prevent_prediction_ledger_mutation();

alter table public.prediction_ledger enable row level security;

drop policy if exists prediction_ledger_select_own on public.prediction_ledger;
create policy prediction_ledger_select_own on public.prediction_ledger
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists prediction_ledger_insert_own on public.prediction_ledger;
create policy prediction_ledger_insert_own on public.prediction_ledger
  for insert to authenticated
  with check (auth.uid() = user_id);

-- Intentionally NO UPDATE or DELETE policies for `authenticated`.

-- ----------------------------------------------------------------------------
-- 7. prediction_outcomes (server-written only; users read their own rows)
-- ----------------------------------------------------------------------------
create table if not exists public.prediction_outcomes (
  user_id uuid not null,
  ledger_id text not null,
  matured_at timestamptz not null default now(),
  actual_price numeric(14,4) not null check (actual_price > 0),
  outcome text not null check (outcome in ('Pending', 'Hit', 'Directional Hit', 'Missed')),
  error_pct numeric(10,4),
  in_range boolean,
  scored_by text not null default 'server',
  updated_at timestamptz not null default now(),
  primary key (user_id, ledger_id),
  foreign key (user_id, ledger_id)
    references public.prediction_ledger(user_id, id)
    on delete cascade
);

create index if not exists idx_prediction_outcomes_user_matured
  on public.prediction_outcomes(user_id, matured_at desc);

drop trigger if exists trg_prediction_outcomes_updated_at on public.prediction_outcomes;
create trigger trg_prediction_outcomes_updated_at
  before update on public.prediction_outcomes
  for each row execute function public.set_updated_at();

alter table public.prediction_outcomes enable row level security;

drop policy if exists prediction_outcomes_select_own on public.prediction_outcomes;
create policy prediction_outcomes_select_own on public.prediction_outcomes
  for select to authenticated
  using (auth.uid() = user_id);

-- Intentionally NO INSERT, UPDATE, or DELETE policies for `authenticated`.
-- Only the server (`service_role` via SUPABASE_SECRET_KEY) writes outcomes.

-- ----------------------------------------------------------------------------
-- 8. Auto-provision profile + default paper account on signup
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data->>'display_name', 80), ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.paper_accounts (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 9. Explicit least-privilege GRANT statements (automatic grants disabled)
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

-- Revoke all defaults first
revoke all on table
  public.profiles,
  public.watchlists,
  public.portfolios,
  public.paper_accounts,
  public.paper_trades,
  public.prediction_ledger,
  public.prediction_outcomes
from public, anon, authenticated;

-- Authenticated user privileges (further restricted by RLS above)
grant select, insert, update, delete on table public.profiles       to authenticated;
grant select, insert, update, delete on table public.watchlists     to authenticated;
grant select, insert, update, delete on table public.portfolios     to authenticated;
grant select, insert, update, delete on table public.paper_accounts to authenticated;
grant select, insert, delete         on table public.paper_trades   to authenticated;
grant select, insert                 on table public.prediction_ledger to authenticated;
grant select                         on table public.prediction_outcomes to authenticated;

-- Server-only role (SUPABASE_SECRET_KEY) privileges
grant select, insert, update, delete on table
  public.profiles,
  public.watchlists,
  public.portfolios,
  public.paper_accounts,
  public.paper_trades,
  public.prediction_ledger,
  public.prediction_outcomes
to service_role;

-- Lock down trigger helper functions from direct RPC execution
revoke all on function public.set_updated_at()                        from public, anon, authenticated;
revoke all on function public.enforce_prediction_ledger_created_at()  from public, anon, authenticated;
revoke all on function public.prevent_prediction_ledger_mutation()    from public, anon, authenticated;
revoke all on function public.handle_new_user()                       from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. Optional verification snippet (run manually in SQL Editor, then rollback)
-- ----------------------------------------------------------------------------
/*
begin;
  -- 1. Create a temp auth user (replace UUIDs if needed)
  insert into auth.users (id, email) values
    ('00000000-0000-0000-0000-0000000000a1', 'test-a@example.com'),
    ('00000000-0000-0000-0000-0000000000b2', 'test-b@example.com');

  -- 2. Verify two users can use the same ledger id without colliding
  --    AND backdated created_at is overwritten with now()
  insert into public.prediction_ledger (
    user_id, id, symbol, horizon, price_at_creation, direction,
    range_low, range_high, stated_confidence, model_id, entry_hash, source, created_at
  ) values
    ('00000000-0000-0000-0000-0000000000a1', 'pred-shared-001', 'INFY', '1W', 1850, 'Bullish', 1800, 1920, 72, 'baseline-v1', 'hash-aaa111', 'demo', '2020-01-01T00:00:00Z'),
    ('00000000-0000-0000-0000-0000000000b2', 'pred-shared-001', 'TCS',  '1W', 4100, 'Neutral', 4000, 4200, 65, 'baseline-v1', 'hash-bbb222', 'demo', '2020-01-01T00:00:00Z');

  select user_id, id, symbol, created_at from public.prediction_ledger where id = 'pred-shared-001';
  -- Expect created_at ~= now(), NOT 2020-01-01!

  -- 3. Direct delete MUST fail (uncomment to confirm exception):
  -- delete from public.prediction_ledger where id = 'pred-shared-001';

  -- 4. Deleting the user account MUST succeed (cascades cleanly):
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
  select count(*) as remaining_for_a from public.prediction_ledger where user_id = '00000000-0000-0000-0000-0000000000a1';
  -- Expect 0!
rollback;
*/
