-- Purchase number counter: PUR-000001, PUR-000002, ...
CREATE SEQUENCE IF NOT EXISTS purchase_no_seq START 1;

-- 1) Purchases (one row per supplier bill, or one "opening" row for old dues)
CREATE TABLE IF NOT EXISTS purchases (
  id                SERIAL PRIMARY KEY,
  purchase_no       VARCHAR(20) NOT NULL UNIQUE
                    DEFAULT ('PUR-' || LPAD(nextval('purchase_no_seq')::text, 6, '0')),
  kind              VARCHAR(10) NOT NULL DEFAULT 'purchase'
                    CHECK (kind IN ('purchase', 'opening')),
  supplier_id       INTEGER NOT NULL REFERENCES suppliers(id),
  warehouse_id      INTEGER REFERENCES warehouses(id),
  supplier_bill_no  VARCHAR(60),
  purchase_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  subtotal          NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount          NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total             NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  amount_paid       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status            VARCHAR(20) NOT NULL DEFAULT 'unpaid'
                    CHECK (status IN ('paid', 'partial', 'unpaid', 'cancelled')),
  previous_balance  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (previous_balance >= 0),
  previous_paid     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (previous_paid >= 0),
  due_date          DATE,
  note              TEXT,
  created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK (kind = 'opening' OR warehouse_id IS NOT NULL)
);

-- 2) Purchase items (the products inside a supplier bill)
CREATE TABLE IF NOT EXISTS purchase_items (
  id           SERIAL PRIMARY KEY,
  purchase_id  INTEGER NOT NULL REFERENCES purchases(id),
  product_id   INTEGER NOT NULL REFERENCES products(id),
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost    NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  line_total   NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

-- 3) Supplier payments (money we gave; a negative amount means the supplier gave money back)
CREATE TABLE IF NOT EXISTS supplier_payments (
  id           SERIAL PRIMARY KEY,
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id),
  purchase_id  INTEGER NOT NULL REFERENCES purchases(id),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount <> 0),
  method       VARCHAR(20) NOT NULL DEFAULT 'cash'
               CHECK (method IN ('cash', 'bank', 'jazzcash', 'easypaisa')),
  note         TEXT,
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases (supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status   ON purchases (status);
CREATE INDEX IF NOT EXISTS idx_purchases_date     ON purchases (purchase_date);
CREATE INDEX IF NOT EXISTS idx_purchases_due      ON purchases (due_date);
CREATE INDEX IF NOT EXISTS idx_pitems_purchase    ON purchase_items (purchase_id);
CREATE INDEX IF NOT EXISTS idx_spay_supplier      ON supplier_payments (supplier_id);
CREATE INDEX IF NOT EXISTS idx_spay_purchase      ON supplier_payments (purchase_id);