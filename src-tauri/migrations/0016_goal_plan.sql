-- The plan of a goal: rhythms (sub-goals, often habits) and steps (tasks).
-- New columns only, empty by default: nothing existing changes.
ALTER TABLE goals ADD COLUMN parent_id TEXT REFERENCES goals(id);  -- rhythm of this goal
ALTER TABLE goals ADD COLUMN why TEXT;                              -- why it matters
ALTER TABLE tasks ADD COLUMN goal_id TEXT REFERENCES goals(id);    -- step of this goal's plan
