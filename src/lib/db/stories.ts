/** User stories of a project backlog (SQLite). Ordering logic: lib/projects/backlog.ts. */
import type { Story, StoryPriority, StoryStatus } from "../projects/backlog";
import { getDb, newId, nowIso } from "./client";

interface StoryRow {
  id: string;
  project_id: string;
  number: number;
  title: string;
  story: string | null;
  criteria: string | null;
  priority: number;
  estimate_hours: number | null;
  start_date: string | null;
  category: string | null;
  status: StoryStatus;
  position: number;
}

export async function listStories(projectId: string): Promise<Story[]> {
  const db = await getDb();
  const [rows, deps] = await Promise.all([
    db.select<StoryRow[]>(
      `SELECT id, project_id, number, title, story, criteria, priority, estimate_hours, start_date, category, status, position
       FROM user_stories WHERE project_id = $1 AND deleted_at IS NULL ORDER BY number`,
      [projectId],
    ),
    db.select<{ story_id: string; depends_on_id: string }[]>(
      `SELECT d.story_id, d.depends_on_id FROM story_deps d
       JOIN user_stories s ON s.id = d.story_id
       JOIN user_stories t ON t.id = d.depends_on_id
       WHERE s.project_id = $1 AND s.deleted_at IS NULL AND t.deleted_at IS NULL`,
      [projectId],
    ),
  ]);
  return rows.map((r) => ({
    id: r.id, projectId: r.project_id, number: r.number, title: r.title, story: r.story, criteria: r.criteria,
    priority: (r.priority as StoryPriority) ?? 2, estimateHours: r.estimate_hours, startDate: r.start_date, category: r.category,
    status: r.status, position: r.position,
    dependsOn: deps.filter((d) => d.story_id === r.id).map((d) => d.depends_on_id),
  }));
}

export type StoryInput = Pick<
  Story, "title" | "story" | "criteria" | "priority" | "estimateHours" | "startDate" | "category" | "status" | "dependsOn"
>;

const cleanCategory = (c: string | null | undefined) => (c && c.trim() ? c.trim().slice(0, 40) : null);

async function setDeps(id: string, dependsOn: string[]): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM story_deps WHERE story_id = $1", [id]);
  for (const dep of new Set(dependsOn)) {
    if (dep !== id) await db.execute("INSERT INTO story_deps (story_id, depends_on_id) VALUES ($1, $2)", [id, dep]);
  }
}

export async function addStory(projectId: string, s: StoryInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO user_stories (id, project_id, number, title, story, criteria, priority, estimate_hours, start_date, category,
       status, position, done_at, created_at, updated_at)
     VALUES ($1, $2, (SELECT COALESCE(MAX(number), 0) + 1 FROM user_stories WHERE project_id = $2), $3, $4, $5, $6, $7, $8, $9, $10,
       (SELECT COALESCE(MAX(position), 0) + 1 FROM user_stories WHERE project_id = $2), $11, $12, $12)`,
    [id, projectId, s.title.trim().slice(0, 500), s.story, s.criteria, s.priority, s.estimateHours, s.startDate,
     cleanCategory(s.category), s.status, s.status === "done" ? now : null, now],
  );
  await setDeps(id, s.dependsOn);
  return id;
}

export async function updateStory(id: string, s: StoryInput): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `UPDATE user_stories SET title = $1, story = $2, criteria = $3, priority = $4, estimate_hours = $5, start_date = $6,
       status = $7, done_at = CASE WHEN $7 = 'done' THEN COALESCE(done_at, $8) ELSE NULL END, category = $9, updated_at = $8
     WHERE id = $10`,
    [s.title.trim().slice(0, 500), s.story, s.criteria, s.priority, s.estimateHours, s.startDate, s.status, now,
     cleanCategory(s.category), id],
  );
  await setDeps(id, s.dependsOn);
}

export async function setStoryStatus(id: string, status: StoryStatus): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `UPDATE user_stories SET status = $1, done_at = CASE WHEN $1 = 'done' THEN COALESCE(done_at, $2) ELSE NULL END,
       updated_at = $2 WHERE id = $3`,
    [status, now, id],
  );
}

/** Manual rank: swap the positions of two stories. */
export async function swapStoryPositions(a: Story, b: Story): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE user_stories SET position = $1, updated_at = $2 WHERE id = $3", [b.position, now, a.id]);
  await db.execute("UPDATE user_stories SET position = $1, updated_at = $2 WHERE id = $3", [a.position, now, b.id]);
}

/** Soft delete; links to and from it are removed. */
export async function deleteStory(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE user_stories SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
  await db.execute("DELETE FROM story_deps WHERE story_id = $1 OR depends_on_id = $1", [id]);
}

/** Estimate only (inline edit in the table). */
export async function setStoryEstimate(id: string, hours: number | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE user_stories SET estimate_hours = $1, updated_at = $2 WHERE id = $3", [hours, nowIso(), id]);
}

/** Priority only (inline edit in the table). */
export async function setStoryPriority(id: string, priority: StoryPriority): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE user_stories SET priority = $1, updated_at = $2 WHERE id = $3", [priority, nowIso(), id]);
}

// ------------------------------------------------------------ several stories at once (selection)

async function updateMany(ids: string[], set: string, values: unknown[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const first = values.length + 2; // $1 = now, $2.. = values, then ids
  await db.execute(
    `UPDATE user_stories SET ${set}, updated_at = $1 WHERE id IN (${ids.map((_, i) => `$${first + i}`).join(", ")})`,
    [nowIso(), ...values, ...ids],
  );
}

export const setStoriesCategory = (ids: string[], category: string | null) =>
  updateMany(ids, "category = $2", [cleanCategory(category)]);
export const setStoriesPriority = (ids: string[], priority: StoryPriority) => updateMany(ids, "priority = $2", [priority]);
export const setStoriesEstimate = (ids: string[], hours: number | null) => updateMany(ids, "estimate_hours = $2", [hours]);
export const setStoriesStatus = (ids: string[], status: StoryStatus) =>
  updateMany(ids, "status = $2, done_at = CASE WHEN $2 = 'done' THEN COALESCE(done_at, $1) ELSE NULL END", [status]);

/** Soft delete of several stories; their links are removed. */
export async function deleteStories(ids: string[]): Promise<void> {
  for (const id of ids) await deleteStory(id);
}

/** Date of a story (planning drag and drop, table); null = placed automatically. */
export async function setStoryStartDate(id: string, day: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE user_stories SET start_date = $1, updated_at = $2 WHERE id = $3", [day, nowIso(), id]);
}

export const setStoriesStartDate = (ids: string[], day: string | null) => updateMany(ids, "start_date = $2", [day]);
