-- Work sessions (focus timer): what they were for and how long. New table only.
CREATE TABLE work_sessions (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  target_kind TEXT,                    -- project, row (client), goal, task, table
  target_id TEXT,
  planned_minutes INTEGER NOT NULL DEFAULT 25,  -- 0 = open-ended
  started_at TEXT NOT NULL,
  ended_at TEXT,                       -- null while running
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_work_sessions_start ON work_sessions(started_at);
