/**
 * Current value of each goal, read from the app's data (habit entries,
 * Finance, Tableaux, tasks). Logic in goals.ts.
 */
import { listEntriesBetween } from "../db/entries";
import { listRecurring, listTxns } from "../db/finance";
import { listDoneTasks, listGoals } from "../db/goals";
import { listColumns, listRows, listTables } from "../db/tables";
import { listGoalSteps, type Task } from "../db/tasks";
import type { GoalContext } from "./describe";
import { today as dayOfDate } from "../dates";
import { goalWindow, habitValue, incomeValue, rowsValue, tasksValue, type LifeGoal } from "./goals";

const dayOf = (iso: string) => dayOfDate(new Date(iso));
const startIso = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toISOString();
};

export async function goalValues(goals: LifeGoal[], today: string): Promise<Record<string, number>> {
  const windows = new Map(goals.map((g) => [g.id, goalWindow(g, today)]));
  const need = (k: LifeGoal["metric"]["kind"]) => goals.filter((g) => g.metric.kind === k);
  const earliest = (list: LifeGoal[]) => list.map((g) => windows.get(g.id)!.from).sort()[0];

  const habits = need("habit");
  const tasks = need("tasks");
  const [entries, fin, rows, done] = await Promise.all([
    habits.length ? listEntriesBetween(startIso(earliest(habits)), new Date(Date.now() + 86_400_000).toISOString()) : [],
    need("income").length ? Promise.all([listTxns(), listRecurring()]) : null,
    need("rows").length ? listRows() : [],
    tasks.length ? listDoneTasks(startIso(earliest(tasks))) : [],
  ]);

  const out: Record<string, number> = {};
  for (const g of goals) {
    const { from, to } = windows.get(g.id)!;
    const m = g.metric;
    out[g.id] = m.kind === "habit" ? habitValue(entries, m, from, to, dayOf)
      : m.kind === "income" ? (fin ? incomeValue(fin[0], fin[1], from, to, today) : 0)
      : m.kind === "rows" ? rowsValue(rows, m)
      : m.kind === "tasks" ? tasksValue(done, m.projectId, from, to, dayOf)
      : g.manualValue;
  }
  return out;
}

/** Goals, their values, and the names needed to describe them. */
export async function loadGoals(
  today: string, base: Pick<GoalContext, "categories" | "subs" | "projects">,
): Promise<{ goals: LifeGoal[]; values: Record<string, number>; ctx: GoalContext; steps: Task[] }> {
  const [goals, tables, columns, steps] = await Promise.all([listGoals(), listTables(), listColumns(), listGoalSteps()]);
  const values = await goalValues(goals, today);
  return { goals, values, ctx: { ...base, tables, columns }, steps };
}
