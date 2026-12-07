ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS previous_balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (previous_balance >= 0),
  ADD COLUMN IF NOT EXISTS previous_paid    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (previous_paid >= 0);