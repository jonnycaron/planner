-- ── philosophy_doc: one living document per user ──────────────────
CREATE TABLE philosophy_doc (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content    text        NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

ALTER TABLE philosophy_doc ENABLE ROW LEVEL SECURITY;

CREATE POLICY "philosophy_doc: owner full access" ON philosophy_doc
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── philosophy_reflections: dated entries accumulating over time ────
CREATE TABLE philosophy_reflections (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE philosophy_reflections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "philosophy_reflections: owner full access" ON philosophy_reflections
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
