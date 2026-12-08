ALTER TABLE invoice_items
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0);

-- Old bills: use the product's current cost (an estimate, only for old rows)
UPDATE invoice_items it
SET cost_price = p.cost_price
FROM products p
WHERE p.id = it.product_id AND it.cost_price = 0;