-- Bill number counter: INV-000001, INV-000002, ...
CREATE SEQUENCE IF NOT EXISTS invoice_no_seq START 1;

-- 1) Invoices (one row per bill)
CREATE TABLE IF NOT EXISTS invoices (
  id            SERIAL PRIMARY KEY,
  invoice_no    VARCHAR(20) NOT NULL UNIQUE
                DEFAULT ('INV-' || LPAD(nextval('invoice_no_seq')::text, 6, '0')),
  customer_id   INTEGER NOT NULL REFERENCES customers(id),
  warehouse_id  INTEGER NOT NULL REFERENCES warehouses(id),
  total         NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  amount_paid   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status        VARCHAR(20) NOT NULL DEFAULT 'unpaid'
                CHECK (status IN ('paid', 'partial', 'unpaid', 'cancelled')),
  note          TEXT,
  created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 2) Invoice items (the products inside a bill)
CREATE TABLE IF NOT EXISTS invoice_items (
  id          SERIAL PRIMARY KEY,
  invoice_id  INTEGER NOT NULL REFERENCES invoices(id),
  product_id  INTEGER NOT NULL REFERENCES products(id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total  NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

-- 3) Payments (money received, always applied to one bill)
CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note         TEXT,
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for fast search and filters
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices (customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status   ON invoices (status);
CREATE INDEX IF NOT EXISTS idx_invoices_created  ON invoices (created_at);
CREATE INDEX IF NOT EXISTS idx_items_invoice     ON invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments (customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice  ON payments (invoice_id);