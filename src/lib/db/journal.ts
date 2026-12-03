/** Short journal (SQLite), one row per day. Logic: lib/journal/journal.ts. */
import type { JournalDay } from "../journal/journal";
import { getDb, nowIso } from "./client";

interface JRow { day: string; intention: string; energy: number | null; win: string }

export async function listJournal(fromDay: string): Promise<JournalDay[]> {
  const db = await getDb();
  return db.select<JRow[]>("SELECT day, intention, energy, win FROM journal WHERE day >= $1 ORDER BY day DESC", [fromDay]);
}

export async function getJournalDay(day: string): Promise<JournalDay> {
  const db = await getDb();
  const rows = await db.select<JRow[]>("SELECT day, intention, energy, win FROM journal WHERE day = $1", [day]);
  return rows[0] ?? { day, intention: "", energy: null, win: "" };
}

/** Change some fields of a day (the others stay). */
export async function saveJournal(day: string, change: Partial<Omit<JournalDay, "day">>): Promise<void> {
  const db = await getDb();
  const cur = await getJournalDay(day);
  const next = { ...cur, ...change };
  const now = nowIso();
  await db.execute(
    `INSERT INTO journal (day, intention, energy, win, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $5)
     ON CONFLICT(day) DO UPDATE SET intention = excluded.intention, energy = excluded.energy, win = excluded.win, updated_at = excluded.updated_at`,
    [day, next.intention.trim().slice(0, 300), next.energy, next.win.trim().slice(0, 300), now],
  );
}
