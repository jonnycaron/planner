create table if not exists task_subtasks (
  id            uuid         primary key default gen_random_uuid(),
  task_id       uuid         not null references tasks(id) on delete cascade,
  user_id       uuid         not null,
  title         text         not null,
  is_completed  boolean      not null default false,
  completed_at  timestamptz,
  order_index   integer      not null default 0,
  created_at    timestamptz  not null default now()
);

alter table task_subtasks enable row level security;

create policy "Users manage own subtasks" on task_subtasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index task_subtasks_task_id_idx on task_subtasks (task_id);
