ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS method VARCHAR(20) NOT NULL DEFAULT 'cash'
  CHECK (method IN ('cash', 'bank', 'jazzcash', 'easypaisa'));