/**
 * Adding to a goal's plan: a step is a task linked to the goal (it shows
 * in Tâches too); a rhythm is a sub-goal counted with a habit (created when
 * none has that name), so "+1" works everywhere (/prospection, widget).
 */
import { app, reloadEntries, reloadTasks } from "../app.svelte";
import { addGoal } from "../db/goals";
import { createHabit } from "../db/habits";
import { addTask } from "../db/tasks";
import { today } from "../dates";
import { normName } from "../habits/habits";
import { parseTaskArgs } from "../parsing/task";
import type { LifeGoal } from "./goals";

/** "Refaire mon portfolio @vendredi" → a task of the goal, due that day. */
export async function addStep(goal: Pick<LifeGoal, "id">, text: string): Promise<void> {
  const parsed = parseTaskArgs(text);
  if ("error" in parsed) throw new Error(parsed.error);
  if (!parsed.title.trim()) throw new Error("Écris l'étape (ex. Refaire mon portfolio @vendredi).");
  await addTask({ title: parsed.title.trim(), dueDate: parsed.dueDate, priority: parsed.priority ?? undefined, goalId: goal.id, plannedFor: parsed.dueDate ?? today() });
  await reloadTasks();
}

/** "Prospection 3 fois par semaine": the habit (found or created) and its sub-goal. */
export async function addRhythm(goal: Pick<LifeGoal, "id">, action: string, per: "week" | "month", count: number): Promise<void> {
  const name = action.trim().slice(0, 40);
  if (!name) throw new Error("Donne un nom à l'action (ex. Prospection).");
  let habit = app.categories.find((c) => normName(c.name) === normName(name));
  if (!habit) {
    await createHabit(name, "target", [], null);
    await reloadEntries();
    habit = app.categories.find((c) => normName(c.name) === normName(name));
  }
  if (!habit) throw new Error(`Habitude « ${name} » introuvable.`);
  const n = Math.max(1, Math.round(count));
  await addGoal({
    name: `${habit.name} ${n} fois par ${per === "week" ? "semaine" : "mois"}`,
    metric: { kind: "habit", habitId: habit.id, subId: null, field: "count" },
    target: n, period: per, startDay: today(), dueDay: null, parentId: goal.id,
  });
  app.goalsVersion++;
}
