-- Purchase returns: goods sent back to the supplier.
-- Stock goes down, the supplier bill gets smaller, and if we had already
-- paid more than the new bill total, the extra comes back as a negative
-- supplier payment (a refund).

CREATE SEQUENCE IF NOT EXISTS purchase_return_no_seq START 1;

-- How many pieces of each purchase line were already returned
ALTER TABLE purchase_items
  ADD COLUMN IF NOT EXISTS returned_qty INTEGER NOT NULL DEFAULT 0 CHECK (returned_qty >= 0);

ALTER TABLE purchase_items
  ADD CONSTRAINT chk_pitems_returned_qty CHECK (returned_qty <= quantity);

-- Total value returned on a purchase (purchases.total is already reduced by it)
ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS returned_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (returned_amount >= 0);

CREATE TABLE IF NOT EXISTS purchase_returns (
  id             SERIAL PRIMARY KEY,
  return_no      VARCHAR(20) NOT NULL UNIQUE
                 DEFAULT ('PRT-' || LPAD(nextval('purchase_return_no_seq')::text, 6, '0')),
  purchase_id    INTEGER NOT NULL REFERENCES purchases(id),
  supplier_id    INTEGER NOT NULL REFERENCES suppliers(id),
  total          NUMERIC(12,2) NOT NULL CHECK (total >= 0),
  refund_amount  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  note           TEXT,
  created_at     TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_return_items (
  id                SERIAL PRIMARY KEY,
  return_id         INTEGER NOT NULL REFERENCES purchase_returns(id),
  purchase_item_id  INTEGER NOT NULL REFERENCES purchase_items(id),
  product_id        INTEGER NOT NULL REFERENCES products(id),
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost         NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  line_total        NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_preturns_purchase ON purchase_returns (purchase_id);
CREATE INDEX IF NOT EXISTS idx_preturns_supplier ON purchase_returns (supplier_id);
CREATE INDEX IF NOT EXISTS idx_pret_items_return ON purchase_return_items (return_id);

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
