CREATE TABLE warehouses (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  code       VARCHAR(20) NOT NULL ,
  address    TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ya b wohi jab unique hu ga jab warehouse active ho gi... ager warehouse delete karaty hn ya in active tu code no nai hu ga unique

CREATE UNIQUE INDEX IF NOT EXISTS warehouses_code_active_unique
  ON warehouses (code) WHERE is_active = true;