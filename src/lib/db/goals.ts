/** Goals (SQLite). Logic: lib/goals/goals.ts; values: lib/goals/values.ts. */
import type { GoalMetric, GoalPeriod, LifeGoal } from "../goals/goals";
import { getDb, newId, nowIso } from "./client";

interface GoalRow {
  id: string; name: string; metric: string; target: number; period: GoalPeriod; start_day: string; due_day: string | null;
  manual_value: number; position: number; parent_id: string | null; why: string | null;
}

const toGoal = (r: GoalRow): LifeGoal => {
  let metric: GoalMetric = { kind: "manual", unit: "" };
  try {
    metric = JSON.parse(r.metric) as GoalMetric;
  } catch {
    // Unreadable: counted by hand.
  }
  return {
    id: r.id, name: r.name, metric, target: r.target, period: r.period, startDay: r.start_day, dueDay: r.due_day,
    manualValue: r.manual_value, position: r.position, parentId: r.parent_id, why: r.why ?? "",
  };
};

export async function listGoals(): Promise<LifeGoal[]> {
  const db = await getDb();
  const rows = await db.select<GoalRow[]>(
    // A rhythm goes with its goal: hidden when the goal is deleted.
    `SELECT g.id, g.name, g.metric, g.target, g.period, g.start_day, g.due_day, g.manual_value, g.position, g.parent_id, g.why
     FROM goals g LEFT JOIN goals p ON p.id = g.parent_id
     WHERE g.deleted_at IS NULL AND (g.parent_id IS NULL OR p.deleted_at IS NULL) ORDER BY g.position, g.created_at`,
  );
  return rows.map(toGoal);
}

export type GoalInput = Omit<LifeGoal, "id" | "position" | "manualValue" | "why" | "parentId"> & { parentId?: string | null };

export async function addGoal(g: GoalInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO goals (id, name, metric, target, period, start_day, due_day, parent_id, position, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $9, (SELECT COALESCE(MAX(position), 0) + 1 FROM goals), $8, $8)`,
    [id, g.name.trim().slice(0, 80) || "Objectif", JSON.stringify(g.metric), g.target, g.period, g.startDay, g.dueDay, now, g.parentId ?? null],
  );
  return id;
}

export async function updateGoal(id: string, g: GoalInput) {
  const db = await getDb();
  await db.execute(
    "UPDATE goals SET name = $1, metric = $2, target = $3, period = $4, start_day = $5, due_day = $6, updated_at = $7 WHERE id = $8",
    [g.name.trim().slice(0, 80) || "Objectif", JSON.stringify(g.metric), g.target, g.period, g.startDay, g.dueDay, nowIso(), id],
  );
}

/** Why the goal matters (one line, shown on top of its plan). */
export async function setWhy(id: string, why: string) {
  const db = await getDb();
  await db.execute("UPDATE goals SET why = $1, updated_at = $2 WHERE id = $3", [why.trim().slice(0, 200) || null, nowIso(), id]);
}

/** Value of a goal counted by hand. */
export async function setManualValue(id: string, value: number) {
  const db = await getDb();
  await db.execute("UPDATE goals SET manual_value = $1, updated_at = $2 WHERE id = $3", [Math.max(0, value), nowIso(), id]);
}

export async function deleteGoal(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE goals SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreGoal(id: string) {
  const db = await getDb();
  await db.execute("UPDATE goals SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

/** Tasks finished since a day (for "tasks done" goals). */
export async function listDoneTasks(fromIso: string): Promise<{ doneAt: string; projectId: string | null }[]> {
  const db = await getDb();
  const rows = await db.select<{ done_at: string; project_id: string | null }[]>(
    "SELECT done_at, project_id FROM tasks WHERE deleted_at IS NULL AND done_at IS NOT NULL AND done_at >= $1", [fromIso],
  );
  return rows.map((r) => ({ doneAt: r.done_at, projectId: r.project_id }));
}
