-- Habits: sub-habits (Sport > Salle, Course…), agenda items that count for
-- a habit once passed, an optional weekly goal. Nothing is removed.

CREATE TABLE habit_subs (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_habit_subs_category ON habit_subs(category_id);

-- The sub-habit an entry counts for (NULL = the habit itself).
ALTER TABLE entries ADD COLUMN sub_id TEXT REFERENCES habit_subs(id);

-- Agenda item → habit it counts for once passed.
-- habit_id NULL: found from the title; '' : counts for nothing.
ALTER TABLE events ADD COLUMN habit_id TEXT;
ALTER TABLE events ADD COLUMN habit_sub_id TEXT REFERENCES habit_subs(id);

-- How many times a week (NULL = no goal).
ALTER TABLE categories ADD COLUMN goal_per_week INTEGER;

-- Existing "activity" values (sport: salle, course…) become sub-habits.
INSERT INTO habit_subs (id, category_id, name, position, created_at, updated_at)
SELECT lower(hex(randomblob(16))), category_id, upper(substr(name, 1, 1)) || substr(name, 2), 0,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (
  SELECT category_id, trim(json_extract(data, '$.activity')) AS name
  FROM entries
  WHERE deleted_at IS NULL AND json_valid(data)
    AND trim(coalesce(json_extract(data, '$.activity'), '')) <> ''
  GROUP BY category_id, lower(trim(json_extract(data, '$.activity')))
);

UPDATE entries SET sub_id = (
  SELECT s.id FROM habit_subs s
  WHERE s.category_id = entries.category_id
    AND lower(s.name) = lower(trim(json_extract(entries.data, '$.activity')))
)
WHERE deleted_at IS NULL AND json_valid(data) AND json_extract(data, '$.activity') IS NOT NULL;
