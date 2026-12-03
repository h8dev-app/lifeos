/** Links between items (SQLite). Logic: lib/links/links.ts. */
import { goalStep, otherEnd, type LinkRef } from "../links/links";
import { getDb, newId, nowIso } from "./client";

interface LinkRow { a_kind: string; a_id: string; b_kind: string; b_id: string }

/** What `self` is linked to (links table, and the goal of a task / the steps of a goal). */
export async function listLinksOf(self: LinkRef): Promise<LinkRef[]> {
  const db = await getDb();
  const rows = await db.select<LinkRow[]>(
    `SELECT a_kind, a_id, b_kind, b_id FROM links WHERE deleted_at IS NULL
     AND ((a_kind = $1 AND a_id = $2) OR (b_kind = $1 AND b_id = $2)) ORDER BY created_at`,
    [self.kind, self.id],
  );
  const out = rows.map((r) => otherEnd({ aKind: r.a_kind, aId: r.a_id, bKind: r.b_kind, bId: r.b_id }, self));
  if (self.kind === "task") {
    const t = await db.select<{ goal_id: string | null }[]>("SELECT goal_id FROM tasks WHERE id = $1", [self.id]);
    if (t[0]?.goal_id) out.unshift({ kind: "goal", id: t[0].goal_id });
  } else if (self.kind === "goal") {
    const t = await db.select<{ id: string }[]>("SELECT id FROM tasks WHERE goal_id = $1 AND deleted_at IS NULL", [self.id]);
    out.push(...t.map((x) => ({ kind: "task" as const, id: x.id })));
  }
  return out;
}

/** Every saved link (both ends), for counts on lists. */
export async function listAllLinks(): Promise<{ a: LinkRef; b: LinkRef }[]> {
  const db = await getDb();
  const rows = await db.select<LinkRow[]>("SELECT a_kind, a_id, b_kind, b_id FROM links WHERE deleted_at IS NULL");
  return rows.map((r) => ({ a: { kind: r.a_kind, id: r.a_id } as LinkRef, b: { kind: r.b_kind, id: r.b_id } as LinkRef }));
}

export async function addLink(a: LinkRef, b: LinkRef): Promise<void> {
  if (a.kind === b.kind && a.id === b.id) return;
  const db = await getDb();
  const step = goalStep(a, b);
  if (step) {
    await db.execute("UPDATE tasks SET goal_id = $1, updated_at = $2 WHERE id = $3", [step.goalId, nowIso(), step.taskId]);
    return;
  }
  const found = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM links WHERE deleted_at IS NULL AND (
       (a_kind = $1 AND a_id = $2 AND b_kind = $3 AND b_id = $4) OR (a_kind = $3 AND a_id = $4 AND b_kind = $1 AND b_id = $2))`,
    [a.kind, a.id, b.kind, b.id],
  );
  if (found[0]?.n) return;
  await db.execute("INSERT INTO links (id, a_kind, a_id, b_kind, b_id, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [newId(), a.kind, a.id, b.kind, b.id, nowIso()]);
}

/** Soft delete (addLink brings it back as a new link). */
export async function removeLink(a: LinkRef, b: LinkRef): Promise<void> {
  const db = await getDb();
  const step = goalStep(a, b);
  if (step) {
    await db.execute("UPDATE tasks SET goal_id = NULL, updated_at = $1 WHERE id = $2 AND goal_id = $3", [nowIso(), step.taskId, step.goalId]);
    return;
  }
  await db.execute(
    `UPDATE links SET deleted_at = $5 WHERE deleted_at IS NULL AND (
       (a_kind = $1 AND a_id = $2 AND b_kind = $3 AND b_id = $4) OR (a_kind = $3 AND a_id = $4 AND b_kind = $1 AND b_id = $2))`,
    [a.kind, a.id, b.kind, b.id, nowIso()],
  );
}
