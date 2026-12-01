/**
 * Island notifications (pure part, tested): what a note carries and how the
 * queue of notes advances. Shown by Island.svelte in its own process.
 */
import type { IconName } from "./ui/iconNames";

export interface IslandNote {
  id: string;
  title: string;
  body?: string;
  /** Short time shown on the right ("14:30", "demain"). */
  when?: string;
  icon?: IconName;
  /** LifeOS view opened by a click (default: agenda). */
  view?: string;
}

/** How long a note stays open (ms), longer when its text is long. */
export function showFor(n: IslandNote): number {
  const words = `${n.title} ${n.body ?? ""}`.trim().split(/\s+/).length;
  return Math.min(12_000, 5_000 + words * 250);
}

/** Add a note unless it is already shown or waiting (several windows, backlog). */
export function enqueue(queue: IslandNote[], current: IslandNote | null, n: IslandNote, seen: Set<string>): IslandNote[] {
  if (seen.has(n.id) || current?.id === n.id || queue.some((q) => q.id === n.id)) return queue;
  return [...queue, n];
}

/** Read a note sent by the main process (anything else is ignored). */
export function parseNote(v: unknown): IslandNote | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.title !== "string" || !o.title.trim()) return null;
  const str = (k: string) => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string).slice(0, 200) : undefined);
  return { id: o.id, title: o.title.slice(0, 120), body: str("body"), when: str("when"), icon: str("icon") as IconName | undefined, view: str("view") };
}
