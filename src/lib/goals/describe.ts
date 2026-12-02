/**
 * Words for a goal: where its number comes from, its unit, a name when
 * none is typed. Needs the names of habits, tables, projects.
 */
import { goalMetrics } from "../projects/modules";
import type { Category } from "../types";
import type { Column, DataTable } from "../tables/tables";
import { PERIODS, type GoalMetric, type GoalPeriod } from "./goals";

export interface GoalContext {
  categories: Category[];
  subs: { id: string; name: string }[];
  tables: DataTable[];
  columns: Column[];
  projects: { id: string; name: string }[];
}

/** Unit shown after the number ("fois", "km", "lignes"…); empty for euros. */
export function unitOf(m: GoalMetric, ctx: GoalContext): string {
  if (m.kind === "habit") {
    const c = ctx.categories.find((x) => x.id === m.habitId);
    const u = c ? goalMetrics(c).find((f) => f.field === m.field)?.unit ?? "" : "";
    return u === "€" ? "" : u;
  }
  if (m.kind === "tasks") return "tâches";
  if (m.kind === "manual") return m.unit;
  return "";
}

/** Whether the number is an amount in euros. */
export function isMoneyGoal(m: GoalMetric, ctx: GoalContext): boolean {
  if (m.kind === "income") return true;
  if (m.kind === "rows") return !!m.sumColumnId && ctx.columns.find((c) => c.id === m.sumColumnId)?.type === "money";
  if (m.kind === "habit") {
    const c = ctx.categories.find((x) => x.id === m.habitId);
    return !!c && goalMetrics(c).find((f) => f.field === m.field)?.unit === "€";
  }
  return false;
}

/** Where the number comes from, in a few words. */
export function sourceLabel(m: GoalMetric, ctx: GoalContext): string {
  if (m.kind === "habit") {
    const c = ctx.categories.find((x) => x.id === m.habitId);
    const s = ctx.subs.find((x) => x.id === m.subId);
    const what = c ? goalMetrics(c).find((f) => f.field === m.field)?.label ?? "" : "";
    return `${c?.name ?? "Habitude supprimée"}${s ? ` › ${s.name}` : ""}${m.field !== "count" && what ? ` · ${what.toLowerCase()}` : ""}`;
  }
  if (m.kind === "income") return "Revenus · Finance";
  if (m.kind === "rows") {
    const t = ctx.tables.find((x) => x.id === m.tableId);
    const col = ctx.columns.find((x) => x.id === m.columnId);
    const sum = ctx.columns.find((x) => x.id === m.sumColumnId);
    return `${t?.name ?? "Tableau supprimé"}${col ? ` · ${col.name} = ${m.value || "vide"}` : ""}${sum ? ` · somme de ${sum.name}` : ""}`;
  }
  if (m.kind === "tasks") return `Tâches faites${m.projectId ? ` · ${ctx.projects.find((p) => p.id === m.projectId)?.name ?? "projet supprimé"}` : ""}`;
  return "Compté à la main";
}

/** A name from what is counted, when none is typed. */
export function suggestName(m: GoalMetric, target: number, period: GoalPeriod, ctx: GoalContext): string {
  const per = period === "total" ? "" : ` ${PERIODS.find((p) => p.value === period)!.label.toLowerCase()}`;
  const n = new Intl.NumberFormat("fr-FR").format(target);
  if (m.kind === "habit") return `${sourceLabel(m, ctx).split(" · ")[0]} : ${n} ${unitOf(m, ctx) || "fois"}${per}`;
  if (m.kind === "income") return `${n} € de revenus${per}`;
  if (m.kind === "rows") {
    const t = ctx.tables.find((x) => x.id === m.tableId);
    return m.sumColumnId ? `${n} € ${m.value ? `« ${m.value} » ` : ""}(${t?.name ?? "tableau"})` : `${n} ${m.value ? `« ${m.value} »` : "lignes"} (${t?.name ?? "tableau"})`;
  }
  if (m.kind === "tasks") return `${n} tâches faites${per}`;
  return `${n}${m.unit ? ` ${m.unit}` : ""}`;
}
