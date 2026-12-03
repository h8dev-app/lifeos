/** Work sessions (SQLite). Logic: lib/work/sessions.ts. */
import type { LinkKind } from "../links/links";
import type { WorkSession } from "../work/sessions";
import { getDb, newId, nowIso } from "./client";

interface SRow { id: string; label: string; target_kind: string | null; target_id: string | null; planned_minutes: number; started_at: string; ended_at: string | null }

const toSession = (r: SRow): WorkSession => ({
  id: r.id, label: r.label, targetKind: r.target_kind as LinkKind | null, targetId: r.target_id, plannedMinutes: r.planned_minutes,
  startedAt: r.started_at, endedAt: r.ended_at,
});
const COLS = "id, label, target_kind, target_id, planned_minutes, started_at, ended_at";

/** Sessions started since `fromIso` (all when omitted), newest first. */
export async function listSessions(fromIso?: string): Promise<WorkSession[]> {
  const db = await getDb();
  const rows = await db.select<SRow[]>(
    `SELECT ${COLS} FROM work_sessions WHERE deleted_at IS NULL ${fromIso ? "AND started_at >= $1" : ""} ORDER BY started_at DESC`,
    fromIso ? [fromIso] : [],
  );
  return rows.map(toSession);
}

export async function runningSession(): Promise<WorkSession | null> {
  const db = await getDb();
  const rows = await db.select<SRow[]>(`SELECT ${COLS} FROM work_sessions WHERE deleted_at IS NULL AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`);
  return rows[0] ? toSession(rows[0]) : null;
}

export async function startSession(s: Pick<WorkSession, "label" | "targetKind" | "targetId" | "plannedMinutes">): Promise<WorkSession> {
  const db = await getDb();
  const now = nowIso();
  // One session at a time: a forgotten one ends now.
  await db.execute("UPDATE work_sessions SET ended_at = $1, updated_at = $1 WHERE ended_at IS NULL", [now]);
  const id = newId();
  await db.execute(
    `INSERT INTO work_sessions (id, label, target_kind, target_id, planned_minutes, started_at, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $6)`,
    [id, s.label.trim().slice(0, 80), s.targetKind, s.targetId, s.plannedMinutes, now],
  );
  return { ...s, id, startedAt: now, endedAt: null };
}

export async function endSession(id: string, endedAt: string) {
  const db = await getDb();
  await db.execute("UPDATE work_sessions SET ended_at = $1, updated_at = $2 WHERE id = $3", [endedAt, nowIso(), id]);
}

export async function setPlanned(id: string, minutes: number) {
  const db = await getDb();
  await db.execute("UPDATE work_sessions SET planned_minutes = $1, updated_at = $2 WHERE id = $3", [minutes, nowIso(), id]);
}

export async function deleteSession(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE work_sessions SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}
