CREATE TABLE products (
  id              SERIAL PRIMARY KEY,
  category_id     INTEGER REFERENCES categories(id),
  name            VARCHAR(150) NOT NULL,
  sku             VARCHAR(50) NOT NULL,
  description     TEXT,
  cost_price      NUMERIC(12,2) NOT NULL CHECK (cost_price >= 0),
  selling_price   NUMERIC(12,2) NOT NULL CHECK (selling_price >= 0),
  stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);



-- sku jab unique hu ga jab product active ho gi... ager product delete karaty hn ya in active tu sku no nai hu ga unique 

CREATE UNIQUE INDEX IF NOT EXISTS products_sku_active_unique
  ON products (sku) WHERE is_active = true;