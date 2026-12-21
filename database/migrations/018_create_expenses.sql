-- Shop expenses: rent, electricity, salary, tea, transport, repair ...
-- Nothing is hard deleted. A wrong entry is cancelled (status = 'cancelled').

CREATE TABLE IF NOT EXISTS expenses (
  id            SERIAL PRIMARY KEY,
  expense_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  category      VARCHAR(60) NOT NULL,
  amount        NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method        VARCHAR(20) NOT NULL DEFAULT 'cash'
                CHECK (method IN ('cash', 'bank', 'jazzcash', 'easypaisa')),
  note          TEXT,
  status        VARCHAR(10) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'cancelled')),
  created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date     ON expenses (expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (LOWER(category));

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
