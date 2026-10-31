-- ── philosophy_versions: permanent, append-only snapshots of the doc ──
CREATE TABLE philosophy_versions (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version_number int         NOT NULL,
  content        text        NOT NULL,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, version_number)
);

ALTER TABLE philosophy_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "philosophy_versions: owner full access" ON philosophy_versions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── philosophy_version_sources: join table — which reflections fed into each version ──
CREATE TABLE philosophy_version_sources (
  version_id    uuid NOT NULL REFERENCES philosophy_versions(id) ON DELETE CASCADE,
  reflection_id uuid NOT NULL REFERENCES philosophy_reflections(id) ON DELETE CASCADE,
  PRIMARY KEY (version_id, reflection_id)
);

ALTER TABLE philosophy_version_sources ENABLE ROW LEVEL SECURITY;
-- RLS via the parent version's user_id; check ownership through the versions join
CREATE POLICY "philosophy_version_sources: owner full access" ON philosophy_version_sources
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM philosophy_versions v
      WHERE v.id = version_id AND v.user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM philosophy_versions v
      WHERE v.id = version_id AND v.user_id = auth.uid()
    )
  );

-- ── Seed: copy current philosophy_doc content into version 1 for each user ──
-- Non-destructive — does not alter philosophy_doc at all.
-- If a user has no doc yet, no seed row is created (the WHERE EXISTS guard).
INSERT INTO philosophy_versions (user_id, version_number, content, note, created_at)
SELECT
  d.user_id,
  1,
  d.content,
  'First synthesis from reflections',
  d.updated_at   -- use the doc's own timestamp so the version date is meaningful
FROM philosophy_doc d
WHERE d.content <> ''  -- skip empty docs
ON CONFLICT (user_id, version_number) DO NOTHING;
