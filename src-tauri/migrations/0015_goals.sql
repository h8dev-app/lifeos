-- Goals linked to the numbers of the app (habits, Finance, Tableaux,
-- tasks) or counted by hand. New table only.
CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  metric TEXT NOT NULL DEFAULT '{"kind":"manual"}',  -- JSON: what is counted (lib/goals)
  target REAL NOT NULL,
  period TEXT NOT NULL DEFAULT 'total' CHECK (period IN ('total', 'week', 'month', 'year')),
  start_day TEXT NOT NULL,             -- YYYY-MM-DD, counted from (total)
  due_day TEXT,                        -- YYYY-MM-DD, deadline (total)
  manual_value REAL NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
