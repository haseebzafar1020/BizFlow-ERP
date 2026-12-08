ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  ADD COLUMN IF NOT EXISTS discount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0);

-- Old bills: subtotal = total, discount = 0
UPDATE invoices SET subtotal = total WHERE subtotal = 0;