ALTER TABLE invoice_item_serials
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMP;

-- Mark every serial on lines that were already fully returned.
UPDATE invoice_item_serials s
SET returned_at = NOW()
FROM invoice_items it
WHERE s.invoice_item_id = it.id
  AND s.returned_at IS NULL
  AND (
    SELECT COALESCE(SUM(ri.quantity), 0)
    FROM sales_return_items ri
    WHERE ri.invoice_item_id = it.id
  ) >= it.quantity;

CREATE INDEX IF NOT EXISTS idx_serials_live
  ON invoice_item_serials (LOWER(serial_no))
  WHERE returned_at IS NULL;

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
