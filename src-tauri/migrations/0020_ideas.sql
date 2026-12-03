-- Idea box: ideas scored by impact, confidence, ease, with a first test.
-- New table only.
CREATE TABLE ideas (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  impact INTEGER NOT NULL DEFAULT 3,
  confidence INTEGER NOT NULL DEFAULT 3,
  ease INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'testing', 'adopted', 'dropped')),
  first_test TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
