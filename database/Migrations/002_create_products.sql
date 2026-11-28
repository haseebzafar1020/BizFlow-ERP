CREATE TABLE products (
  id              SERIAL PRIMARY KEY,
  category_id     INTEGER REFERENCES categories(id),
  name            VARCHAR(150) NOT NULL,
  sku             VARCHAR(50) NOT NULL UNIQUE,
  description     TEXT,
  cost_price      NUMERIC(12,2) NOT NULL CHECK (cost_price >= 0),
  selling_price   NUMERIC(12,2) NOT NULL CHECK (selling_price >= 0),
  stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);