-- ── habits: add day-of-week schedule (0=Sun … 6=Sat)
ALTER TABLE habits
  ADD COLUMN days_of_week integer[] NOT NULL DEFAULT ARRAY[0,1,2,3,4,5,6];

-- ── tasks: capture exact completion time (for heatmap)
ALTER TABLE tasks ADD COLUMN completed_at timestamptz;

-- ── tasks: extend category to include 'relationship'
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_category_check;
ALTER TABLE tasks
  ADD CONSTRAINT tasks_category_check
  CHECK (category IN ('work', 'personal', 'relationship'));

-- ── journal_entries: structured five-field format
ALTER TABLE journal_entries
  ADD COLUMN wins              text,
  ADD COLUMN challenges        text,
  ADD COLUMN skills_learned    text,
  ADD COLUMN growth_reflections text,
  ADD COLUMN goals_hit         text;

-- ── journal_entries: one entry per user per day (enables UPSERT)
ALTER TABLE journal_entries
  ADD CONSTRAINT journal_entries_user_date_unique UNIQUE (user_id, entry_date);
