CREATE SEQUENCE IF NOT EXISTS return_no_seq START 1;

CREATE TABLE IF NOT EXISTS sales_returns (
  id            SERIAL PRIMARY KEY,
  return_no     VARCHAR(20) NOT NULL UNIQUE
                DEFAULT ('RET-' || LPAD(nextval('return_no_seq')::text, 6, '0')),
  invoice_id    INTEGER NOT NULL REFERENCES invoices(id),
  customer_id   INTEGER NOT NULL REFERENCES customers(id),
  warehouse_id  INTEGER NOT NULL REFERENCES warehouses(id),
  total         NUMERIC(12,2) NOT NULL CHECK (total >= 0),
  refund_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  note          TEXT,
  created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_return_items (
  id               SERIAL PRIMARY KEY,
  return_id        INTEGER NOT NULL REFERENCES sales_returns(id),
  invoice_item_id  INTEGER NOT NULL REFERENCES invoice_items(id),
  product_id       INTEGER NOT NULL REFERENCES products(id),
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  unit_price       NUMERIC(12,2) NOT NULL,
  line_total       NUMERIC(12,2) NOT NULL,
  cost_price       NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- Total returned so far on a bill (for display)
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS returned_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (returned_amount >= 0);

-- A refund is saved as a negative payment
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_amount_check;
ALTER TABLE payments ADD CONSTRAINT payments_amount_nonzero CHECK (amount <> 0);

CREATE INDEX IF NOT EXISTS idx_returns_invoice ON sales_returns (invoice_id);
CREATE INDEX IF NOT EXISTS idx_return_items_item ON sales_return_items (invoice_item_id);