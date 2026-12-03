-- Quotes and invoices (Finance › Pro). New table only. A paid invoice
-- creates an income in fin_transactions (txn_id).
CREATE TABLE pro_docs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('quote', 'invoice')),
  number TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  client TEXT NOT NULL DEFAULT '',
  row_id TEXT,                         -- client form (data_rows)
  project_id TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  issued_on TEXT NOT NULL,
  due_on TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  paid_on TEXT,
  txn_id TEXT,
  quote_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
