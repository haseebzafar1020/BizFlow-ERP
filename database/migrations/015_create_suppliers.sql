CREATE TABLE IF NOT EXISTS suppliers (
  id               SERIAL PRIMARY KEY,
  name             VARCHAR(150) NOT NULL,
  phone            VARCHAR(30),
  email            VARCHAR(150),
  address          TEXT,
  opening_balance  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  is_active        BOOLEAN NOT NULL DEFAULT true,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (LOWER(name));