-- Single net worth target per user (same pattern as philosophy_doc)
CREATE TABLE financial_net_worth_target (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target     numeric     NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

ALTER TABLE financial_net_worth_target ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financial_net_worth_target: owner full access" ON financial_net_worth_target
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
