-- Add optional savings target to financial_accounts
-- NULL means no target set — only savings-type accounts typically use this
ALTER TABLE financial_accounts
  ADD COLUMN IF NOT EXISTS target numeric NULL;
