-- ── financial_accounts: manually-maintained account list ───────────
CREATE TABLE financial_accounts (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text        NOT NULL,
  type       text        NOT NULL DEFAULT 'savings'
                         CHECK (type IN ('checking', 'savings', 'investment', 'property', 'debt', 'other')),
  balance    numeric     NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE financial_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financial_accounts: owner full access" ON financial_accounts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── financial_spending: monthly totals per category ─────────────────
-- month is stored as YYYY-MM text (e.g. '2026-08')
CREATE TABLE financial_spending (
  id       uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  uuid    NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text    NOT NULL,
  month    text    NOT NULL,
  amount   numeric NOT NULL DEFAULT 0,
  UNIQUE (user_id, category, month)
);

ALTER TABLE financial_spending ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financial_spending: owner full access" ON financial_spending
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── financial_net_worth_history: daily snapshots for trend ──────────
-- At most one snapshot per user per day (upserted on every balance save).
CREATE TABLE financial_net_worth_history (
  id          uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid    NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recorded_at date    NOT NULL DEFAULT CURRENT_DATE,
  total       numeric NOT NULL,
  UNIQUE (user_id, recorded_at)
);

ALTER TABLE financial_net_worth_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financial_net_worth_history: owner full access" ON financial_net_worth_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
