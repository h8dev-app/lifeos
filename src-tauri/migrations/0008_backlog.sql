-- Backlog of user stories for projects (module "backlog").
CREATE TABLE user_stories (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  number INTEGER NOT NULL,            -- #1, #2… inside the project
  title TEXT NOT NULL,
  story TEXT,                         -- "En tant que …, je veux …, afin de …"
  criteria TEXT,                      -- acceptance criteria, one per line
  priority INTEGER NOT NULL DEFAULT 2 CHECK (priority IN (1, 2, 3, 4)),  -- MoSCoW
  points INTEGER,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  position INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_stories_project ON user_stories(project_id);

-- story_id depends on depends_on_id (must be done before).
CREATE TABLE story_deps (
  story_id TEXT NOT NULL REFERENCES user_stories(id),
  depends_on_id TEXT NOT NULL REFERENCES user_stories(id),
  PRIMARY KEY (story_id, depends_on_id)
);
