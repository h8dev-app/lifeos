-- Projects made of the modules the user picks (JSON, see lib/projects/modules.ts).
-- NULL = project created before: the development set of modules.
ALTER TABLE projects ADD COLUMN modules TEXT;
