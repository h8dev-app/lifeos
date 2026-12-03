/**
 * Everything that can be linked, with its title: tasks, table rows,
 * goals, projects, notes, agenda items, habits. Read once and kept a few
 * seconds (the picker and the links of a dialog share it).
 */
import { app } from "../app.svelte";
import { addDays, formatDay, today } from "../dates";
import { listEvents } from "../db/events";
import { listGoals } from "../db/goals";
import { listIdeas } from "../db/ideas";
import { IDEA_STATUS } from "../ideas/ideas";
import { listNotes } from "../db/notes";
import { listColumns, listRows, listTables } from "../db/tables";
import { listTasksForLinks } from "../db/tasks";
import { rowTitle } from "../tables/tables";
import { refKey, type LinkItem } from "./links";

let cache: { at: number; items: Promise<LinkItem[]> } | null = null;

/** Forget the index (an item was created, renamed or deleted). */
export const invalidateLinkIndex = () => { cache = null; };

async function build(): Promise<LinkItem[]> {
  const t = today();
  const [tasks, tables, columns, rows, goals, notes, events, ideas] = await Promise.all([
    listTasksForLinks(), listTables(), listColumns(), listRows(), listGoals(), listNotes(), listEvents(addDays(t, -120), addDays(t, 365)), listIdeas(),
  ]);
  const goalName = new Map(goals.map((g) => [g.id, g.name]));
  return [
    ...tables.map((t) => {
      const n = rows.filter((r) => r.tableId === t.id).length;
      return { kind: "table" as const, id: t.id, title: t.name, hint: `${n} ligne${n > 1 ? "s" : ""}`, tableId: t.id };
    }),
    ...rows.map((r) => {
      const table = tables.find((x) => x.id === r.tableId);
      return { kind: "row" as const, id: r.id, title: rowTitle(r, columns.filter((c) => c.tableId === r.tableId)), hint: table?.name ?? "", tableId: r.tableId, done: r.missing };
    }),
    ...tasks.map((x) => ({ kind: "task" as const, id: x.id, title: x.title, hint: x.done ? "faite" : x.dueDate ? formatDay(x.dueDate) : "", done: x.done })),
    ...goals.map((g) => ({ kind: "goal" as const, id: g.id, title: g.name, hint: g.parentId ? `rythme de ${goalName.get(g.parentId) ?? "?"}` : "" })),
    ...app.projects.map((p) => ({ kind: "project" as const, id: p.id, title: p.name, hint: p.status === "done" ? "fini" : "", done: p.status === "done" })),
    ...events.map((e) => ({ kind: "event" as const, id: e.id, title: e.title, hint: formatDay(e.day), day: e.day, done: e.day < t })),
    ...notes.map((n) => ({ kind: "note" as const, id: n.id, title: n.title, hint: n.folder })),
    ...app.categories.filter((c) => !c.isSystem).map((c) => ({ kind: "habit" as const, id: c.id, title: c.name, hint: "" })),
    ...ideas.map((i) => ({ kind: "idea" as const, id: i.id, title: i.title, hint: IDEA_STATUS[i.status], done: i.status === "dropped" })),
  ];
}

export function linkIndex(): Promise<LinkItem[]> {
  if (!cache || Date.now() - cache.at > 15_000) {
    const items = build();
    cache = { at: Date.now(), items };
    items.catch(() => { cache = null; });
  }
  return cache.items;
}

/** Index by "kind:id". */
export async function linkMap(): Promise<Map<string, LinkItem>> {
  return new Map((await linkIndex()).map((i) => [refKey(i), i]));
}
