/**
 * Course notes and exams (pure, tested).
 *
 * Course notes of a project are filed in categories (one per subject,
 * "binder sections" in the database). Exams belong to a category and link
 * the course notes to revise.
 */

export interface BinderSection {
  id: string;
  projectId: string;
  name: string;
  color: string;
  position: number;
}

/** A course note as the binder sees it. */
export interface BinderNote {
  id: string;
  title: string;
  /** Divider it is filed under; null = not filed yet. */
  sectionId: string | null;
  position: number;
}

export interface Exam {
  id: string;
  projectId: string;
  title: string;
  day: string; // YYYY-MM-DD
  time: string | null; // HH:MM
  sectionId: string | null;
  details: string | null;
  grade: string | null;
  noteIds: string[];
}

export const SECTION_COLORS = ["#7c9cff", "#5fc492", "#f0a35e", "#f28bb3", "#a78bfa", "#2dd4bf", "#e5b450", "#ef6b6b"];

/** Id used for the "not filed" divider. */
export const UNFILED = "__unfiled__";

/** "aujourd'hui", "demain", "dans 12 j", "il y a 3 j". */
export function countdown(day: string, today: string): string {
  const d = (s: string) => {
    const [y, m, dd] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  const n = Math.round((d(day) - d(today)) / 86_400_000);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return "demain";
  if (n === -1) return "hier";
  return n > 0 ? `dans ${n} j` : `il y a ${-n} j`;
}

/** Upcoming exams first (soonest first), then past ones (most recent first). */
export function sortExams(exams: Exam[], today: string): { upcoming: Exam[]; past: Exam[] } {
  const key = (e: Exam) => `${e.day} ${e.time ?? "99:99"}`;
  return {
    upcoming: exams.filter((e) => e.day >= today).sort((a, b) => key(a).localeCompare(key(b))),
    past: exams.filter((e) => e.day < today).sort((a, b) => key(b).localeCompare(key(a))),
  };
}

/** Exams a note is linked to. */
export const examsOfNote = (exams: Exam[], noteId: string) => exams.filter((e) => e.noteIds.includes(noteId));
