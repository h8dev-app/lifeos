-- Course binder (dividers = subjects, pages = course notes) and exams
-- linked to course notes. Notes themselves are unchanged.
CREATE TABLE binder_sections (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  color TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_binder_sections_project ON binder_sections(project_id);

-- Where a course note is filed (no row = not filed yet).
CREATE TABLE binder_pages (
  note_id TEXT PRIMARY KEY REFERENCES notes(id),
  project_id TEXT NOT NULL REFERENCES projects(id),
  section_id TEXT REFERENCES binder_sections(id),
  position INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE exams (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  day TEXT NOT NULL,                  -- YYYY-MM-DD
  time TEXT,                          -- HH:MM
  section_id TEXT REFERENCES binder_sections(id),
  details TEXT,
  grade TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_exams_project ON exams(project_id);

CREATE TABLE exam_notes (
  exam_id TEXT NOT NULL REFERENCES exams(id),
  note_id TEXT NOT NULL REFERENCES notes(id),
  PRIMARY KEY (exam_id, note_id)
);
