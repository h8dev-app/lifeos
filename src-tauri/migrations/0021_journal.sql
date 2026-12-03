-- Short journal: one row per day (intention, energy 1-5, a win). New table only.
CREATE TABLE journal (
  day TEXT PRIMARY KEY,                -- YYYY-MM-DD
  intention TEXT NOT NULL DEFAULT '',
  energy INTEGER,                      -- 1..5, null = not noted
  win TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
