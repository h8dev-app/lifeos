-- Finance: categories, operations (expenses, incomes, transfers) and
-- monthly items (incomes and obligations). Amounts in cents.
CREATE TABLE fin_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'income')),
  budget_cents INTEGER,                -- optional monthly budget (expenses)
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE fin_transactions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  day TEXT NOT NULL,                   -- YYYY-MM-DD
  label TEXT NOT NULL DEFAULT '',
  category_id TEXT REFERENCES fin_categories(id),
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_fin_transactions_day ON fin_transactions(day);

CREATE TABLE fin_recurring (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  label TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category_id TEXT REFERENCES fin_categories(id),
  day_of_month INTEGER NOT NULL DEFAULT 1 CHECK (day_of_month BETWEEN 1 AND 31),
  start_month TEXT NOT NULL,           -- YYYY-MM
  end_month TEXT,                      -- YYYY-MM, included
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- Starting categories (renamable, deletable).
INSERT INTO fin_categories (id, name, color, kind, position, created_at, updated_at) VALUES
  ('fin-cat-alimentation', 'Alimentation', '#338ced', 'expense', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-logement', 'Logement', '#e76624', 'expense', 2, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-transport', 'Transport', '#00a888', 'expense', 3, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-loisirs', 'Loisirs', '#d28e05', 'expense', 4, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-abonnements', 'Abonnements', '#e24d8b', 'expense', 5, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-sante', 'Santé', '#0aac23', 'expense', 6, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-shopping', 'Shopping', '#9887ef', 'expense', 7, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-etudes', 'Études', '#eb6263', 'expense', 8, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-salaire', 'Salaire', '#338ced', 'income', 9, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-aides', 'Aides et bourses', '#00a888', 'income', 10, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('fin-cat-autres-revenus', 'Autres revenus', '#9887ef', 'income', 11, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
