-- Serial numbers / IMEI sold on a bill
CREATE TABLE IF NOT EXISTS invoice_item_serials (
  id               SERIAL PRIMARY KEY,
  invoice_item_id  INTEGER NOT NULL REFERENCES invoice_items(id),
  product_id       INTEGER NOT NULL REFERENCES products(id),
  serial_no        VARCHAR(60) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_serials_item ON invoice_item_serials (invoice_item_id);
CREATE INDEX IF NOT EXISTS idx_serials_no   ON invoice_item_serials (LOWER(serial_no));

-- Warranty (months) per bill line, due date per bill
ALTER TABLE invoice_items
  ADD COLUMN IF NOT EXISTS warranty_months INTEGER NOT NULL DEFAULT 0
  CHECK (warranty_months >= 0);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS due_date DATE;
CREATE INDEX IF NOT EXISTS idx_invoices_due ON invoices (due_date);