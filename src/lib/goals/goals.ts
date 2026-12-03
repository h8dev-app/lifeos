/**
 * Goals linked to the numbers of the app: a habit (count or a field such
 * as km), the incomes of Finance, rows of a table (count or sum of an
 * amount), tasks done, or a number counted by hand. Per week, month, year,
 * or by a date; the pace says whether it is on track. Pure, tested.
 */
import { addDays, daysBetween } from "../dates";
import { formatEuros, occurrences, type Recurring, type Txn } from "../finance/finance";
import type { Row } from "../tables/tables";

export type GoalMetric =
  | { kind: "habit"; habitId: string; subId: string | null; field: string }
  | { kind: "income" }
  | { kind: "rows"; tableId: string; columnId: string | null; value: string | null; sumColumnId: string | null }
  | { kind: "tasks"; projectId: string | null }
  | { kind: "manual"; unit: string };

export type GoalPeriod = "total" | "week" | "month" | "year";

export interface LifeGoal {
  id: string;
  name: string;
  metric: GoalMetric;
  target: number;
  period: GoalPeriod;
  /** Counted from (period "total"). */
  startDay: string;
  /** Deadline (period "total"); null = none. */
  dueDay: string | null;
  manualValue: number;
  position: number;
  /** A rhythm of this goal (part of its plan); null = a goal of its own. */
  parentId: string | null;
  /** Why it matters. */
  why: string;
}

export const PERIODS: { value: GoalPeriod; label: string; short: string }[] = [
  { value: "week", label: "Par semaine", short: "cette semaine" },
  { value: "month", label: "Par mois", short: "ce mois-ci" },
  { value: "year", label: "Par an", short: "cette année" },
  { value: "total", label: "Au total", short: "au total" },
];

/** A metric that counts what exists now (rows of a table): no period. */
export const isStateMetric = (m: GoalMetric) => m.kind === "rows" || m.kind === "manual";

/** Days counted (inclusive) for the period containing `today`. */
export function goalWindow(g: Pick<LifeGoal, "period" | "startDay" | "dueDay">, today: string): { from: string; to: string } {
  const [y, m, d] = today.split("-").map(Number);
  if (g.period === "week") {
    const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
    const from = addDays(today, -dow);
    return { from, to: addDays(from, 6) };
  }
  if (g.period === "month") {
    const last = new Date(y, m, 0).getDate();
    const mm = String(m).padStart(2, "0");
    return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, "0")}` };
  }
  if (g.period === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: g.startDay, to: g.dueDay ?? "9999-12-31" };
}

export type PaceStatus = "done" | "ahead" | "ontrack" | "behind" | "missed" | "open";

export interface Pace {
  /** 0..100 of the target. */
  pct: number;
  status: PaceStatus;
  /** Value expected by today on a steady pace; null without an end. */
  expected: number | null;
  /** Days left after today; null without an end. */
  daysLeft: number | null;
}

/** Where a goal stands today against a steady pace to its end. */
export function goalPace(g: Pick<LifeGoal, "period" | "startDay" | "dueDay" | "target">, value: number, today: string): Pace {
  const pct = g.target > 0 ? Math.min(100, Math.round((value / g.target) * 100)) : 0;
  const { from, to } = goalWindow(g, today);
  const bounded = g.period !== "total" || g.dueDay !== null;
  const daysLeft = bounded ? daysBetween(today, to) : null;
  if (value >= g.target && g.target > 0) return { pct, status: "done", expected: g.target, daysLeft };
  if (!bounded) return { pct, status: "open", expected: null, daysLeft: null };
  if (daysLeft !== null && daysLeft < 0) return { pct, status: "missed", expected: g.target, daysLeft };
  const total = daysBetween(from, to) + 1;
  const elapsed = Math.min(total, Math.max(0, daysBetween(from, today) + 1));
  const expected = (g.target * elapsed) / total;
  if (value >= expected) return { pct, status: "ahead", expected, daysLeft };
  // Late only when a whole unit is missing (1 client in a month is not late
  // on day 2), never in the first days, and not when close to the pace.
  const early = elapsed / total < 0.15;
  const wholeMissing = Math.floor(expected + 1e-9) - value >= 1;
  const close = value / expected >= 0.75;
  return { pct, status: early || !wholeMissing || close ? "ontrack" : "behind", expected, daysLeft };
}

export const STATUS_LABELS: Record<PaceStatus, string> = {
  done: "Atteint", ahead: "En avance", ontrack: "Dans les temps", behind: "En retard", missed: "Pas atteint", open: "En cours",
};

// ------------------------------------------------------------ values

/** Habit: number of entries (field "count") or sum of a numeric field, between two days. */
export function habitValue(
  entries: { categoryId: string; subId: string | null; occurredAt: string; data: Record<string, unknown> }[],
  m: Extract<GoalMetric, { kind: "habit" }>,
  from: string,
  to: string,
  dayOf: (iso: string) => string,
): number {
  const mine = entries.filter((e) => e.categoryId === m.habitId && (m.subId === null || e.subId === m.subId)
    && dayOf(e.occurredAt) >= from && dayOf(e.occurredAt) <= to);
  if (m.field === "count") return mine.length;
  const sum = mine.reduce((s, e) => s + (typeof e.data[m.field] === "number" ? (e.data[m.field] as number) : 0), 0);
  return Math.round(sum * 100) / 100;
}

/** Incomes (euros) between two days: operations and monthly incomes already come. */
export function incomeValue(txns: Txn[], recurring: Recurring[], from: string, to: string, today: string): number {
  const end = to < today ? to : today;
  let cents = txns.filter((t) => t.kind === "income" && t.day >= from && t.day <= end).reduce((s, t) => s + t.amountCents, 0);
  // Monthly incomes of every month in the window, up to today.
  let month = from.slice(0, 7);
  const last = end.slice(0, 7);
  for (let i = 0; month <= last && i < 240; i++) {
    for (const o of occurrences(recurring.filter((r) => r.kind === "income"), month, today)) {
      if (o.day >= from && o.day <= end) cents += o.amountCents;
    }
    const [y, m] = month.split("-").map(Number);
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  return cents / 100;
}

/** Rows of a table (optionally where a column has a value): count, or sum of an amount column. */
export function rowsValue(rows: Row[], m: Extract<GoalMetric, { kind: "rows" }>): number {
  const mine = rows.filter((r) => r.tableId === m.tableId && !r.missing && (!m.columnId || (r.cells[m.columnId] ?? "") === (m.value ?? "")));
  if (!m.sumColumnId) return mine.length;
  return Math.round(mine.reduce((s, r) => s + (Number(r.cells[m.sumColumnId!]) || 0), 0) * 100) / 100;
}

/** Tasks finished between two days (of a project, or all). */
export function tasksValue(tasks: { doneAt: string | null; projectId: string | null }[], projectId: string | null, from: string, to: string, dayOf: (iso: string) => string): number {
  return tasks.filter((t) => t.doneAt && (!projectId || t.projectId === projectId) && dayOf(t.doneAt) >= from && dayOf(t.doneAt) <= to).length;
}

/** "1 200 €", "7", "12,5 km". */
export function formatGoalValue(n: number, money: boolean, unit = ""): string {
  if (money) return formatEuros(Math.round(n * 100), Number.isInteger(n));
  const s = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n).replace(/\u202f/g, "\u00a0");
  return unit ? `${s}\u00a0${unit}` : s;
}

/** "J-12", "aujourd'hui", "fini depuis 3 j". */
export function daysLeftLabel(days: number | null): string {
  if (days === null) return "";
  if (days === 0) return "dernier jour";
  if (days < 0) return `fini depuis ${-days} j`;
  return days === 1 ? "encore 1 jour" : `encore ${days} jours`;
}

// ------------------------------------------------------------ the plan

export interface Rhythm {
  /** How much per `per` (rounded). */
  amount: number;
  per: "jour" | "semaine" | "mois";
  /** Once every N `per` when less than one per week. */
  every?: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The steady pace needed for what is left in the days left (today counted). Null when nothing is left or no end. */
export function neededRhythm(remaining: number, daysLeft: number | null, money = false): Rhythm | null {
  if (remaining <= 0 || daysLeft === null || daysLeft < 0) return null;
  const perDay = remaining / (daysLeft + 1);
  if (money) {
    return daysLeft >= 45 ? { amount: Math.round(perDay * 30.44), per: "mois" } : { amount: Math.round(perDay * 7), per: "semaine" };
  }
  if (perDay >= 1) return { amount: round1(perDay), per: "jour" };
  if (perDay * 7 >= 1) return { amount: round1(perDay * 7), per: "semaine" };
  return { amount: 1, per: "semaine", every: Math.max(2, Math.round(1 / (perDay * 7))) };
}

/** "~2 par semaine", "~1 toutes les 3 semaines", "~350 € par mois". */
export function rhythmText(r: Rhythm, money = false, unit = ""): string {
  const n = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(r.amount);
  const what = money ? `${n} €` : unit ? `${n} ${unit}` : n;
  if (r.every) return `~${what} toutes les ${r.every} semaines`;
  return `~${what} par ${r.per}`;
}

export interface Conversion {
  won: number;
  /** Rows at a final step (won or lost). */
  decided: number;
  /** won / decided; null with fewer than 3 decided rows. */
  rate: number | null;
}

/** How many of the rows that reached a final step reached the one counted ("Signé"). */
export function stepConversion(rows: Row[], columnId: string, won: string, closed: string[]): Conversion {
  const mine = rows.filter((r) => !r.missing);
  const w = mine.filter((r) => r.cells[columnId] === won).length;
  const decided = mine.filter((r) => closed.includes(r.cells[columnId] ?? "")).length;
  return { won: w, decided, rate: decided >= 3 ? w / decided : null };
}
