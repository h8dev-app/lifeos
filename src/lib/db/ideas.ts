/** Ideas (SQLite). Logic: lib/ideas/ideas.ts. */
import type { Idea, IdeaStatus } from "../ideas/ideas";
import { getDb, newId, nowIso } from "./client";

interface IRow { id: string; title: string; note: string; impact: number; confidence: number; ease: number; status: IdeaStatus; first_test: string; created_at: string }

const toIdea = (r: IRow): Idea => ({
  id: r.id, title: r.title, note: r.note, impact: r.impact, confidence: r.confidence, ease: r.ease, status: r.status, firstTest: r.first_test, createdAt: r.created_at,
});

export async function listIdeas(): Promise<Idea[]> {
  const db = await getDb();
  const rows = await db.select<IRow[]>("SELECT id, title, note, impact, confidence, ease, status, first_test, created_at FROM ideas WHERE deleted_at IS NULL");
  return rows.map(toIdea);
}

export async function addIdea(title: string): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute("INSERT INTO ideas (id, title, created_at, updated_at) VALUES ($1, $2, $3, $3)", [id, title.trim().slice(0, 140), now]);
  return id;
}

export async function updateIdea(i: Idea) {
  const db = await getDb();
  await db.execute(
    "UPDATE ideas SET title = $1, note = $2, impact = $3, confidence = $4, ease = $5, status = $6, first_test = $7, updated_at = $8 WHERE id = $9",
    [i.title.trim().slice(0, 140) || "Idée", i.note, i.impact, i.confidence, i.ease, i.status, i.firstTest.trim().slice(0, 200), nowIso(), i.id],
  );
}

export async function deleteIdea(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE ideas SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreIdea(id: string) {
  const db = await getDb();
  await db.execute("UPDATE ideas SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}
