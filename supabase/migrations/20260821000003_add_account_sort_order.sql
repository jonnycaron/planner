-- Add manual sort order to financial_accounts
ALTER TABLE financial_accounts
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

-- Initialize sort_order for existing rows by name within each user's accounts
UPDATE financial_accounts fa
SET sort_order = sub.rn
FROM (
  SELECT id,
    (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY name) - 1)::integer AS rn
  FROM financial_accounts
) sub
WHERE fa.id = sub.id;
