/**
 * Links between items of every tab: a client (table row) with its tasks,
 * appointments and notes; a goal with the clients it counts on… Links go
 * both ways. A task linked to a goal is a step of its plan (tasks.goal_id).
 * Pure, tested.
 */
import type { IconName } from "../ui/iconNames";

export type LinkKind = "table" | "task" | "row" | "goal" | "project" | "note" | "event" | "habit" | "idea";

export interface LinkRef {
  kind: LinkKind;
  id: string;
}

/** An item that can be linked, with what is needed to show and open it. */
export interface LinkItem extends LinkRef {
  title: string;
  /** Table name, folder, date… */
  hint: string;
  done?: boolean;
  /** Row: its table (a table: itself). */
  tableId?: string;
  /** Event: its day. */
  day?: string;
}

export const KINDS: Record<LinkKind, { label: string; icon: IconName }> = {
  table: { label: "Tableau", icon: "table" },
  row: { label: "Fiche", icon: "sheet" },
  task: { label: "Tâche", icon: "square-check" },
  goal: { label: "Objectif", icon: "goal" },
  project: { label: "Projet", icon: "briefcase" },
  event: { label: "Agenda", icon: "calendar" },
  note: { label: "Note", icon: "file-text" },
  habit: { label: "Habitude", icon: "flame" },
  idea: { label: "Idée", icon: "sparkles" },
};

export const KIND_ORDER: LinkKind[] = ["table", "row", "task", "goal", "project", "idea", "event", "note", "habit"];

export const refKey = (r: LinkRef) => `${r.kind}:${r.id}`;
export const sameRef = (a: LinkRef, b: LinkRef) => a.kind === b.kind && a.id === b.id;

/** A task and a goal: saved as the task's goal (a step of the plan). */
export function goalStep(a: LinkRef, b: LinkRef): { taskId: string; goalId: string } | null {
  if (a.kind === "task" && b.kind === "goal") return { taskId: a.id, goalId: b.id };
  if (a.kind === "goal" && b.kind === "task") return { taskId: b.id, goalId: a.id };
  return null;
}

/** The other end of a saved link, seen from `self`. */
export function otherEnd(l: { aKind: string; aId: string; bKind: string; bId: string }, self: LinkRef): LinkRef {
  return l.aKind === self.kind && l.aId === self.id
    ? { kind: l.bKind as LinkKind, id: l.bId }
    : { kind: l.aKind as LinkKind, id: l.aId };
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Items matching every word of the query (title or hint), not excluded;
 * titles starting with the query first, then by kind, open tasks before
 * done ones. Empty query: the first ones of each kind.
 */
export function searchItems(items: LinkItem[], query: string, exclude: Set<string>, limit = 40): LinkItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const q = fold(query.trim());
  const rank = (i: LinkItem) =>
    (q && fold(i.title).startsWith(q) ? 0 : 10) + KIND_ORDER.indexOf(i.kind) + (i.done ? 20 : 0);
  return items
    .filter((i) => !exclude.has(refKey(i)))
    .filter((i) => {
      const hay = fold(`${i.title} ${i.hint}`);
      return words.every((w) => hay.includes(w));
    })
    .map((i, n) => ({ i, r: rank(i), n }))
    .sort((a, b) => a.r - b.r || a.n - b.n)
    .slice(0, limit)
    .map((x) => x.i);
}
