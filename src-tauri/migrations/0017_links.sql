-- Links between items of any tab (a client row and its tasks, a goal and
-- its notes…). New table only.
CREATE TABLE links (
  id TEXT PRIMARY KEY,
  a_kind TEXT NOT NULL,
  a_id TEXT NOT NULL,
  b_kind TEXT NOT NULL,
  b_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_links_a ON links(a_kind, a_id);
CREATE INDEX idx_links_b ON links(b_kind, b_id);
