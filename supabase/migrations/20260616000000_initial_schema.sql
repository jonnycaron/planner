-- ============================================================
-- Jonny's Planner — Initial Schema
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ────────────────────────────────────────────────────────────
-- 1. clients
-- ────────────────────────────────────────────────────────────
create table clients (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  email       text,
  phone       text,
  company     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table clients enable row level security;

create policy "clients: owner full access" on clients
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 2. tasks
-- ────────────────────────────────────────────────────────────
create table tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  client_id   uuid references clients(id) on delete set null,
  title       text not null,
  description text,
  due_date    date,
  priority    text check (priority in ('low', 'medium', 'high')) default 'medium',
  status      text check (status in ('todo', 'in_progress', 'done')) default 'todo',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table tasks enable row level security;

create policy "tasks: owner full access" on tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 3. habits
-- ────────────────────────────────────────────────────────────
create table habits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  description   text,
  frequency     text check (frequency in ('daily', 'weekly', 'monthly')) default 'daily',
  target_count  integer not null default 1,
  color         text,
  icon          text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

alter table habits enable row level security;

create policy "habits: owner full access" on habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 4. habit_logs
-- ────────────────────────────────────────────────────────────
create table habit_logs (
  id            uuid primary key default gen_random_uuid(),
  habit_id      uuid not null references habits(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  completed_at  date not null default current_date,
  notes         text,
  created_at    timestamptz not null default now(),
  unique (habit_id, completed_at)
);

alter table habit_logs enable row level security;

create policy "habit_logs: owner full access" on habit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 5. goals
-- ────────────────────────────────────────────────────────────
create table goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  title        text not null,
  description  text,
  category     text,
  target_date  date,
  status       text check (status in ('active', 'completed', 'paused', 'abandoned')) default 'active',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table goals enable row level security;

create policy "goals: owner full access" on goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 6. goal_items
-- ────────────────────────────────────────────────────────────
create table goal_items (
  id            uuid primary key default gen_random_uuid(),
  goal_id       uuid not null references goals(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  title         text not null,
  is_completed  boolean not null default false,
  completed_at  timestamptz,
  order_index   integer not null default 0,
  created_at    timestamptz not null default now()
);

alter table goal_items enable row level security;

create policy "goal_items: owner full access" on goal_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 7. journal_entries
-- ────────────────────────────────────────────────────────────
create table journal_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text,
  content     text not null,
  mood        text check (mood in ('great', 'good', 'neutral', 'bad', 'awful')),
  tags        text[] default '{}',
  entry_date  date not null default current_date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table journal_entries enable row level security;

create policy "journal_entries: owner full access" on journal_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- 8. reminders
-- ────────────────────────────────────────────────────────────
create table reminders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  task_id      uuid references tasks(id) on delete cascade,
  title        text not null,
  description  text,
  remind_at    timestamptz not null,
  is_sent      boolean not null default false,
  created_at   timestamptz not null default now()
);

alter table reminders enable row level security;

create policy "reminders: owner full access" on reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────
-- updated_at auto-trigger helper
-- ────────────────────────────────────────────────────────────
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_clients_updated_at
  before update on clients
  for each row execute function set_updated_at();

create trigger trg_tasks_updated_at
  before update on tasks
  for each row execute function set_updated_at();

create trigger trg_goals_updated_at
  before update on goals
  for each row execute function set_updated_at();

create trigger trg_journal_entries_updated_at
  before update on journal_entries
  for each row execute function set_updated_at();
