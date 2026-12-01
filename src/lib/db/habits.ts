/** Habits in SQLite: sub-habits, weekly goal, check-ins (entries), agenda counting. Logic: lib/habits/habits.ts. */
import { getDb, newId, nowIso } from "./client";
import { addEntry, type RecentEntry } from "./entries";
import { eventKey, type HabitSub } from "../habits/habits";
import { slugify } from "../parsing/slash";
import { createCategory } from "./categories";

// ------------------------------------------------------------ sub-habits

export async function listSubs(): Promise<HabitSub[]> {
  const db = await getDb();
  const rows = await db.select<{ id: string; category_id: string; name: string }[]>(
    "SELECT id, category_id, name FROM habit_subs WHERE deleted_at IS NULL ORDER BY position, name",
  );
  return rows.map((r) => ({ id: r.id, habitId: r.category_id, name: r.name }));
}

export async function addSub(habitId: string, name: string): Promise<string> {
  const db = await getDb();
  const clean = name.trim().slice(0, 40);
  if (!clean) throw new Error("Donne un nom (ex. Salle).");
  const same = await db.select<{ id: string }[]>(
    "SELECT id FROM habit_subs WHERE deleted_at IS NULL AND category_id = $1 AND name = $2 COLLATE NOCASE", [habitId, clean],
  );
  if (same[0]) return same[0].id;
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habit_subs (id, category_id, name, position, created_at, updated_at)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM habit_subs WHERE category_id = $2), $4, $4)`,
    [id, habitId, clean, now],
  );
  return id;
}

export async function renameSub(id: string, name: string): Promise<void> {
  const clean = name.trim().slice(0, 40);
  if (!clean) return;
  const db = await getDb();
  await db.execute("UPDATE habit_subs SET name = $1, updated_at = $2 WHERE id = $3", [clean, nowIso(), id]);
}

/** Soft delete: its past check-ins stay and count for the habit itself. */
export async function deleteSub(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE habit_subs SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreSub(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE habit_subs SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

// ------------------------------------------------------------ habits

export async function listGoals(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.select<{ id: string; goal_per_week: number | null }[]>(
    "SELECT id, goal_per_week FROM categories WHERE deleted_at IS NULL AND goal_per_week IS NOT NULL",
  );
  return new Map(rows.map((r) => [r.id, r.goal_per_week!]));
}

export async function setGoal(habitId: string, perWeek: number | null): Promise<void> {
  const db = await getDb();
  const n = perWeek && perWeek > 0 ? Math.min(50, Math.round(perWeek)) : null;
  await db.execute("UPDATE categories SET goal_per_week = $1, updated_at = $2 WHERE id = $3", [n, nowIso(), habitId]);
}

export async function renameHabit(id: string, name: string, icon: string | null): Promise<void> {
  const clean = name.trim().slice(0, 40);
  if (!clean) return;
  const db = await getDb();
  await db.execute("UPDATE categories SET name = $1, icon = $2, updated_at = $3 WHERE id = $4", [clean, icon, nowIso(), id]);
}

/** New habit (its /command is made from the name) with its sub-habits. */
export async function createHabit(name: string, icon: string | null, subs: string[], goal: number | null): Promise<string> {
  const clean = name.trim().slice(0, 40);
  const slug = slugify(clean);
  if (!slug) throw new Error("Donne un nom à l'habitude (ex. Sport).");
  const db = await getDb();
  const taken = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM categories WHERE slug = $1", [slug]);
  if (taken[0]?.n) throw new Error(`/${slug} existe déjà.`);
  await createCategory({ slug, name: clean, icon, fields: [] });
  const [{ id }] = await db.select<{ id: string }[]>("SELECT id FROM categories WHERE slug = $1", [slug]);
  for (const s of subs) if (s.trim()) await addSub(id, s);
  if (goal) await setGoal(id, goal);
  return id;
}

// ------------------------------------------------------------ check-ins

/** +1 now (or at `at`) for a habit or one of its sub-habits. Returns the entry id. */
export const checkIn = (habitId: string, subId: string | null, at?: string) => addEntry(habitId, {}, "manual", at, subId);

/** Check-ins since `fromIso` (counts, history). */
export async function listCheckins(fromIso: string): Promise<RecentEntry[]> {
  const db = await getDb();
  const rows = await db.select<{ id: string; category_id: string; sub_id: string | null; occurred_at: string; data: string; source: RecentEntry["source"]; external_id: string | null }[]>(
    `SELECT id, category_id, sub_id, occurred_at, data, source, external_id FROM entries
     WHERE deleted_at IS NULL AND occurred_at >= $1 ORDER BY occurred_at DESC`,
    [fromIso],
  );
  return rows.map((r) => ({
    id: r.id, categoryId: r.category_id, subId: r.sub_id, occurredAt: r.occurred_at,
    data: JSON.parse(r.data), source: r.source, externalId: r.external_id,
  }));
}

/** Agenda items already counted, removed ones included (removing a +1 is final). */
export async function countedEventKeys(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.select<{ external_id: string }[]>("SELECT external_id FROM entries WHERE external_id LIKE 'event:%'");
  return new Set(rows.map((r) => r.external_id));
}

/**
 * Count an agenda item that is over. If the same habit (and sub-habit) was
 * already noted by hand that day, that entry is linked to the item instead
 * (no double count). Returns the new entry id, or null when linked.
 */
export async function countEvent(eventId: string, habitId: string, subId: string | null, at: string, day: string): Promise<string | null> {
  const db = await getDb();
  const [y, m, d] = day.split("-").map(Number);
  const from = new Date(y, m - 1, d).toISOString();
  const to = new Date(y, m - 1, d + 1).toISOString();
  const manual = await db.select<{ id: string }[]>(
    `SELECT id FROM entries WHERE deleted_at IS NULL AND external_id IS NULL AND category_id = $1
       AND (sub_id IS $2 OR $2 IS NULL OR sub_id IS NULL) AND occurred_at >= $3 AND occurred_at < $4
     ORDER BY occurred_at DESC LIMIT 1`,
    [habitId, subId, from, to],
  );
  if (manual[0]) {
    await db.execute("UPDATE entries SET external_id = $1, sub_id = COALESCE(sub_id, $2), updated_at = $3 WHERE id = $4",
      [eventKey(eventId), subId, nowIso(), manual[0].id]);
    return null;
  }
  return addEntry(habitId, {}, "manual", at, subId, eventKey(eventId));
}

/** Link (or unlink with "") an agenda item to a habit; null = from its title. */
export async function setEventHabit(eventId: string, habitId: string | null, subId: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE events SET habit_id = $1, habit_sub_id = $2, updated_at = $3 WHERE id = $4",
    [habitId, habitId ? subId : null, nowIso(), eventId]);
}
