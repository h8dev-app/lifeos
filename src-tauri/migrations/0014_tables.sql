-- Tables ("Tableaux"): our own small spreadsheets (clients & prospects…).
-- New tables only: nothing existing changes.
CREATE TABLE data_tables (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'list',
  position INTEGER NOT NULL DEFAULT 0,
  source_kind TEXT CHECK (source_kind IN ('csv', 'xlsx', 'gsheet')),  -- null: typed here
  source_ref TEXT,                     -- file path or Google Sheets link
  source_sheet TEXT,                   -- sheet of a workbook
  source_key TEXT,                     -- column id matching source rows
  synced_at TEXT,
  view TEXT NOT NULL DEFAULT 'grid' CHECK (view IN ('grid', 'board')),
  board_column TEXT,                   -- choice column of the board
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE data_columns (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES data_tables(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text',
  options TEXT NOT NULL DEFAULT '{}',  -- JSON: choices, followup
  source_name TEXT,                    -- header in the source; null: LifeOS only
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_data_columns_table ON data_columns(table_id);

CREATE TABLE data_rows (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES data_tables(id),
  cells TEXT NOT NULL DEFAULT '{}',    -- JSON {column id: text}
  source_key TEXT,                     -- key of the source row (linked tables)
  missing INTEGER NOT NULL DEFAULT 0,  -- 1: no longer in the source, kept
  position REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_data_rows_table ON data_rows(table_id);
