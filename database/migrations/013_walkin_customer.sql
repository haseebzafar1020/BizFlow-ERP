ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS is_walkin BOOLEAN NOT NULL DEFAULT false;

-- Only one walk-in customer is allowed
CREATE UNIQUE INDEX IF NOT EXISTS one_walkin_customer
  ON customers (is_walkin) WHERE is_walkin;

-- Mark your existing "Walk in customer" row
UPDATE customers
SET is_walkin = true
WHERE id = (SELECT id FROM customers WHERE name ILIKE 'walk%in%' ORDER BY id LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM customers WHERE is_walkin);

-- If there was none, create it
INSERT INTO customers (name)
SELECT 'Walk-in Customer'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE is_walkin);