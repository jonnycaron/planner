-- Free-text journal entries for the Finance page.
-- Same shape and RLS pattern as philosophy_reflections.
CREATE TABLE financial_journal_entries (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE financial_journal_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financial_journal_entries: owner full access" ON financial_journal_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
