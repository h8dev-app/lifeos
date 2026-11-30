/**
 * Backlog of user stories (pure, tested): MoSCoW priority, estimates,
 * dependencies between stories, recommended order, blocked stories,
 * dependency cycles.
 *
 * Recommended order = a story always comes after the stories it depends
 * on; among the stories that can be done, the highest priority first,
 * then the manual rank.
 */

export type StoryPriority = 1 | 2 | 3 | 4;
export type StoryStatus = "todo" | "doing" | "done";

export const STORY_PRIORITIES: { id: StoryPriority; label: string; short: string; color: string }[] = [
  { id: 1, label: "Indispensable (Must)", short: "Must", color: "var(--error)" },
  { id: 2, label: "Important (Should)", short: "Should", color: "var(--warn)" },
  { id: 3, label: "Souhaitable (Could)", short: "Could", color: "var(--accent)" },
  { id: 4, label: "Pas pour cette version (Won't)", short: "Won't", color: "var(--text-muted)" },
];

export const storyPriority = (p: number) => STORY_PRIORITIES.find((x) => x.id === p) ?? STORY_PRIORITIES[1];

export const STORY_STATUSES: { id: StoryStatus; label: string }[] = [
  { id: "todo", label: "À faire" },
  { id: "doing", label: "En cours" },
  { id: "done", label: "Terminée" },
];

export interface Story {
  id: string;
  projectId: string;
  /** #1, #2… inside the project. */
  number: number;
  title: string;
  /** "En tant que …, je veux …, afin de …" */
  story: string | null;
  /** Acceptance criteria, one per line. */
  criteria: string | null;
  priority: StoryPriority;
  /** Estimated work, in hours (see schedule.ts); null = not estimated. */
  estimateHours: number | null;
  /** Own start date (YYYY-MM-DD); null = planned after the previous story. */
  startDate: string | null;
  status: StoryStatus;
  /** Manual rank among stories of the same priority (lower = first). */
  position: number;
  /** Ids of the stories this one depends on. */
  dependsOn: string[];
}

const byPriority = (a: Story, b: Story) => a.priority - b.priority || a.position - b.position || a.number - b.number;

/** Stories it depends on that are not done yet. */
export function blockers(story: Story, all: Story[]): Story[] {
  return story.dependsOn
    .map((id) => all.find((s) => s.id === id))
    .filter((s): s is Story => !!s && s.status !== "done");
}

/**
 * Recommended order of the open stories (Kahn's algorithm, priority first
 * among the available ones). Stories caught in a dependency cycle cannot be
 * ordered: they are returned in `cyclic`.
 */
export function recommendedOrder(all: Story[]): { order: Story[]; cyclic: Story[] } {
  const open = all.filter((s) => s.status !== "done");
  const openIds = new Set(open.map((s) => s.id));
  // Only dependencies on open stories still constrain the order.
  const waitingOn = new Map(open.map((s) => [s.id, new Set(s.dependsOn.filter((d) => openIds.has(d) && d !== s.id))]));
  const order: Story[] = [];
  const left = new Set(open.map((s) => s.id));
  while (left.size) {
    const ready = open.filter((s) => left.has(s.id) && waitingOn.get(s.id)!.size === 0).sort(byPriority);
    if (ready.length === 0) break; // the rest is a cycle
    const next = ready[0];
    order.push(next);
    left.delete(next.id);
    for (const w of waitingOn.values()) w.delete(next.id);
  }
  return { order, cyclic: open.filter((s) => left.has(s.id)).sort(byPriority) };
}

/** True if making `storyId` depend on `dependencyId` would close a loop. */
export function wouldCreateCycle(all: Story[], storyId: string, dependencyId: string): boolean {
  if (storyId === dependencyId) return true;
  // A loop exists if `dependencyId` already (indirectly) depends on `storyId`.
  const seen = new Set<string>();
  const stack = [dependencyId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === storyId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(all.find((s) => s.id === id)?.dependsOn ?? []));
  }
  return false;
}

/** Stories that depend on `id` (to warn before deleting it). */
export const dependents = (all: Story[], id: string) => all.filter((s) => s.dependsOn.includes(id));

export function backlogTotals(all: Story[]): { open: number; done: number; hoursLeft: number; hoursDone: number; unestimated: number } {
  const hours = (l: Story[]) => l.reduce((n, s) => n + (s.estimateHours ?? 0), 0);
  const done = all.filter((s) => s.status === "done");
  const open = all.filter((s) => s.status !== "done");
  return {
    open: open.length, done: done.length, hoursLeft: hours(open), hoursDone: hours(done),
    unestimated: open.filter((s) => !s.estimateHours).length,
  };
}
