-- User stories: estimate in hours instead of points, optional own start date.
-- Existing points are converted (1→1 h, 2→2 h, 3→½ day, 5→1 day, 8→2 days,
-- 13→3 days, 21→1 week); the points column is kept as it was.
ALTER TABLE user_stories ADD COLUMN estimate_hours REAL;
ALTER TABLE user_stories ADD COLUMN start_date TEXT;
UPDATE user_stories SET estimate_hours = CASE points
  WHEN 1 THEN 1 WHEN 2 THEN 2 WHEN 3 THEN 4 WHEN 5 THEN 7 WHEN 8 THEN 14 WHEN 13 THEN 21 WHEN 21 THEN 35
  ELSE NULL END
WHERE points IS NOT NULL;
