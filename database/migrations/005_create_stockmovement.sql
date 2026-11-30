CREATE TABLE stock_movements (
  id               SERIAL PRIMARY KEY,
  product_id       INTEGER NOT NULL REFERENCES products(id),
  warehouse_id     INTEGER NOT NULL REFERENCES warehouses(id),
  quantity_change  INTEGER NOT NULL,
  type             VARCHAR(30) NOT NULL,
  reason           TEXT,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW()
);