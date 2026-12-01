import type { EntryData, EntrySource } from "../types";
import { getDb, newId, nowIso } from "./client";
import { toLocalDate } from "../dates";

export interface RecentEntry {
  id: string;
  categoryId: string;
  /** Sub-habit (Sport › Salle), null = the habit itself. */
  subId: string | null;
  occurredAt: string;
  data: EntryData;
  source: EntrySource;
  /** "event:<id>" when it comes from an agenda item. */
  externalId: string | null;
}

interface EntryRow {
  id: string;
  category_id: string;
  sub_id: string | null;
  occurred_at: string;
  data: string;
  source: EntrySource;
  external_id: string | null;
}

const COLS = "id, category_id, sub_id, occurred_at, data, source, external_id";
const toEntry = (r: EntryRow): RecentEntry => ({
  id: r.id, categoryId: r.category_id, subId: r.sub_id, occurredAt: r.occurred_at,
  data: JSON.parse(r.data) as EntryData, source: r.source, externalId: r.external_id,
});

export async function addEntry(
  categoryId: string,
  data: EntryData,
  source: EntrySource = "manual",
  occurredAt: string = nowIso(),
  subId: string | null = null,
  externalId: string | null = null,
): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO entries (id, category_id, sub_id, occurred_at, data, source, external_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
    [id, categoryId, subId, occurredAt, JSON.stringify(data), source, externalId, now],
  );
  return id;
}

export async function listRecentEntries(limit = 10): Promise<RecentEntry[]> {
  const db = await getDb();
  const rows = await db.select<EntryRow[]>(
    `SELECT ${COLS} FROM entries
     WHERE deleted_at IS NULL ORDER BY occurred_at DESC LIMIT $1`,
    [limit],
  );
  return rows.map(toEntry);
}

/** Soft delete: the row stays, for the future sync. */
export async function deleteEntry(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE entries SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

/** Undo deleteEntry. */
export async function restoreEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE entries SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

/** Entries whose `occurred_at` is in `[fromIso, toIso)`, oldest first. */
export async function listEntriesBetween(fromIso: string, toIso: string): Promise<RecentEntry[]> {
  const db = await getDb();
  const rows = await db.select<EntryRow[]>(
    `SELECT ${COLS} FROM entries
     WHERE deleted_at IS NULL AND occurred_at >= $1 AND occurred_at < $2 ORDER BY occurred_at`,
    [fromIso, toIso],
  );
  return rows.map(toEntry);
}

/** Insert entries coming from an external source; already known `external_id`s are skipped. Returns how many were added. */
export async function addExternalEntries(
  categoryId: string,
  source: EntrySource,
  items: { externalId: string; occurredAt: string; data: EntryData }[],
): Promise<number> {
  const db = await getDb();
  let added = 0;
  for (const it of items) {
    const now = nowIso();
    const r = await db.execute(
      `INSERT INTO entries (id, category_id, occurred_at, data, source, external_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7) ON CONFLICT(external_id) DO NOTHING`,
      [newId(), categoryId, it.occurredAt, JSON.stringify(it.data), source, it.externalId, now],
    );
    added += r.rowsAffected;
  }
  return added;
}

/** Which of these `external_id`s are already in the DB (deleted rows included). */
export async function knownExternalIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const db = await getDb();
  const params = ids.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await db.select<{ external_id: string }[]>(
    `SELECT external_id FROM entries WHERE external_id IN (${params})`,
    ids,
  );
  return new Set(rows.map((r) => r.external_id));
}

/** Local days (YYYY-MM-DD) with at least one entry, per category, over the last `days` days. */
export async function entryDaysByCategory(days = 120): Promise<{ categoryId: string; day: string }[]> {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await db.select<{ category_id: string; occurred_at: string }[]>(
    "SELECT category_id, occurred_at FROM entries WHERE deleted_at IS NULL AND occurred_at >= $1",
    [since],
  );
  const seen = new Set<string>();
  const out: { categoryId: string; day: string }[] = [];
  for (const r of rows) {
    const day = toLocalDate(new Date(r.occurred_at));
    const key = `${r.category_id}|${day}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ categoryId: r.category_id, day });
  }
  return out;
}
