/**
 * What each task is linked to, shown on its card (client, goal…): read
 * from the links and the goals of the plans.
 */
import { listAllLinks } from "../db/links";
import { linkMap } from "./index";
import { refKey, type LinkKind } from "./links";

export const taskBadges = $state({
  byTask: {} as Record<string, { kind: LinkKind; title: string }[]>,
  goals: {} as Record<string, string>,
});

export async function loadTaskBadges(): Promise<void> {
  const [links, idx] = await Promise.all([listAllLinks(), linkMap()]);
  const by: Record<string, { kind: LinkKind; title: string }[]> = {};
  for (const { a, b } of links) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (x.kind !== "task") continue;
      const item = idx.get(refKey(y));
      if (item) (by[x.id] ??= []).push({ kind: item.kind, title: item.title });
    }
  }
  const goals: Record<string, string> = {};
  for (const i of idx.values()) if (i.kind === "goal") goals[i.id] = i.title;
  taskBadges.byTask = by;
  taskBadges.goals = goals;
}
