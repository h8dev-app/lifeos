/**
 * Course binder and exams (pure, tested).
 *
 * The binder of a project holds its course notes ("pages") behind tab
 * dividers ("intercalaires", one per subject). Pages are shown two by two
 * like an open book: each section starts with its divider page, then its
 * notes. Exams belong to a subject and link the course notes to revise.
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

export type BinderPage =
  | { kind: "divider"; sectionId: string; name: string; color: string; notes: BinderNote[] }
  | { kind: "note"; note: BinderNote; sectionId: string; color: string };

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

/**
 * Every page of the binder, in order: for each divider, its page then its
 * notes; unfiled notes at the end (behind a grey divider) when there are any.
 */
export function binderPages(sections: BinderSection[], notes: BinderNote[]): BinderPage[] {
  const pages: BinderPage[] = [];
  const known = new Set(sections.map((s) => s.id));
  for (const s of [...sections].sort(byPosition)) {
    const mine = notes.filter((n) => n.sectionId === s.id).sort((a, b) => byPosition(a, b) || a.title.localeCompare(b.title));
    pages.push({ kind: "divider", sectionId: s.id, name: s.name, color: s.color, notes: mine });
    for (const note of mine) pages.push({ kind: "note", note, sectionId: s.id, color: s.color });
  }
  const loose = notes.filter((n) => !n.sectionId || !known.has(n.sectionId)).sort((a, b) => a.title.localeCompare(b.title));
  if (loose.length) {
    pages.push({ kind: "divider", sectionId: UNFILED, name: "Non classées", color: "#9a9ca3", notes: loose });
    for (const note of loose) pages.push({ kind: "note", note, sectionId: UNFILED, color: "#9a9ca3" });
  }
  return pages;
}

/** Index of the spread (two pages) that shows page `i`. */
export const spreadOf = (pageIndex: number) => Math.floor(pageIndex / 2);

/** Number of spreads for `count` pages (at least one, even if empty). */
export const spreadCount = (count: number) => Math.max(1, Math.ceil(count / 2));

/** First page of a divider (to jump there from its tab). */
export function sectionPageIndex(pages: BinderPage[], sectionId: string): number {
  return pages.findIndex((p) => p.kind === "divider" && p.sectionId === sectionId);
}

/** Pages to revise for an exam: its linked notes, in binder order. */
export function examPages(pages: BinderPage[], exam: Pick<Exam, "noteIds">): number[] {
  return pages.flatMap((p, i) => (p.kind === "note" && exam.noteIds.includes(p.note.id) ? [i] : []));
}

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
