ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS is_opening BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS is_opening BOOLEAN NOT NULL DEFAULT false;

CREATE SEQUENCE IF NOT EXISTS invoice_opening_no_seq START 1;
CREATE SEQUENCE IF NOT EXISTS purchase_opening_no_seq START 1;

-- Mark legacy opening purchases only when they have no item rows.
UPDATE purchases
SET is_opening = true
WHERE kind = 'opening'
  AND NOT EXISTS (
    SELECT 1
    FROM purchase_items
    WHERE purchase_items.purchase_id = purchases.id
  );

CREATE INDEX IF NOT EXISTS idx_invoices_opening
  ON invoices (customer_id, created_at)
  WHERE is_opening = true;

CREATE INDEX IF NOT EXISTS idx_purchases_opening
  ON purchases (supplier_id, created_at)
  WHERE is_opening = true;

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
