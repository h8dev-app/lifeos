/**
 * Personal finance, pure part (tested): amounts in cents, monthly incomes
 * and obligations (recurring), month summaries, totals by category and
 * over time. Recurring items are not stored as operations: each month they
 * are counted as if they happened on their day ("à venir" until then).
 */

export type TxnKind = "income" | "expense" | "transfer";

export interface FinCategory {
  id: string;
  name: string;
  color: string;
  kind: "expense" | "income";
  /** Optional monthly budget (expense categories), in cents. */
  budgetCents: number | null;
}

export interface Txn {
  id: string;
  kind: TxnKind;
  /** Always positive, in cents. */
  amountCents: number;
  day: string; // YYYY-MM-DD
  label: string;
  categoryId: string | null;
  note: string | null;
  /** Set on monthly items counted for a month (not stored as operations). */
  recurringId?: string;
  /** Monthly item whose day has not come yet this month. */
  upcoming?: boolean;
}

export interface Recurring {
  id: string;
  kind: "income" | "expense";
  label: string;
  amountCents: number;
  categoryId: string | null;
  /** Day of the month (1-31; the last day for shorter months). */
  dayOfMonth: number;
  startMonth: string; // YYYY-MM
  endMonth: string | null; // YYYY-MM, included
}

/**
 * Category colours: the validated categorical palette (fixed order, never
 * cycled past eight: more categories reuse it but charts fold to "Autres").
 */
export const FIN_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

// ------------------------------------------------------------------ amounts

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const EUR_ROUND = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** 123450 → "1 234,50 €" (round = no cents). */
export const formatEuros = (cents: number, round = false) =>
  (round ? EUR_ROUND : EUR).format(cents / 100).replace(/ | /g, " ");

/** "12", "12,5", "12.50€", "1 234,56" → cents; null if not an amount. */
export function parseEuros(raw: string): number | null {
  const v = raw.trim().replace(/€|eur(os?)?$/i, "").replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const cents = Math.round(Number(v) * 100);
  return cents > 0 ? cents : null;
}

// ------------------------------------------------------------------ months

export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "2026-11" → "novembre 2026" (short: "nov."). */
export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return short
    ? d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" })
    : d.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** The `count` months ending with `last`, oldest first. */
export const lastMonths = (last: string, count: number) =>
  Array.from({ length: count }, (_, i) => addMonths(last, i - count + 1));

// ------------------------------------------------------------------ recurring

/** Monthly incomes and obligations counted for `month`. */
export function occurrences(recurring: Recurring[], month: string, today: string): Txn[] {
  return recurring
    .filter((r) => r.startMonth <= month && (!r.endMonth || month <= r.endMonth))
    .map((r) => {
      const day = `${month}-${String(Math.min(Math.max(1, r.dayOfMonth), daysInMonth(month))).padStart(2, "0")}`;
      return {
        id: `${r.id}@${month}`, kind: r.kind, amountCents: r.amountCents, day, label: r.label,
        categoryId: r.categoryId, note: null, recurringId: r.id, upcoming: day > today,
      };
    });
}

/** Everything of a month: operations + monthly items, newest first. */
export function monthItems(month: string, txns: Txn[], recurring: Recurring[], today: string): Txn[] {
  return [...txns.filter((t) => monthOf(t.day) === month), ...occurrences(recurring, month, today)]
    .sort((a, b) => b.day.localeCompare(a.day) || a.label.localeCompare(b.label));
}

export interface MonthSummary {
  income: number;
  expense: number;
  transfer: number;
  /** Income − expenses − transfers. */
  balance: number;
  /** Monthly obligations still to come this month. */
  upcoming: number;
}

export function summarize(items: Txn[]): MonthSummary {
  const sum = (k: TxnKind) => items.filter((t) => t.kind === k).reduce((n, t) => n + t.amountCents, 0);
  const income = sum("income");
  const expense = sum("expense");
  const transfer = sum("transfer");
  const upcoming = items.filter((t) => t.upcoming && t.kind === "expense").reduce((n, t) => n + t.amountCents, 0);
  return { income, expense, transfer, balance: income - expense - transfer, upcoming };
}

/** Monthly incomes minus monthly obligations ("reste à vivre" before other expenses). */
export function monthlyFree(recurring: Recurring[], month: string): number {
  const active = recurring.filter((r) => r.startMonth <= month && (!r.endMonth || month <= r.endMonth));
  return active.reduce((n, r) => n + (r.kind === "income" ? r.amountCents : -r.amountCents), 0);
}

// ------------------------------------------------------------------ categories and time

export interface CategoryTotal {
  id: string | null; // null = no category, "__other__" = folded
  name: string;
  color: string;
  cents: number;
  share: number; // 0..1
}

/**
 * Expenses by category, largest first. Beyond `max` slices the rest folds
 * into "Autres" (a chart never gets a generated ninth colour).
 */
export function byCategory(items: Txn[], categories: FinCategory[], kind: TxnKind = "expense", max = 7): CategoryTotal[] {
  const totals = new Map<string | null, number>();
  for (const t of items.filter((x) => x.kind === kind)) totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountCents);
  const all = [...totals.values()].reduce((a, b) => a + b, 0);
  const rows = [...totals.entries()]
    .map(([id, cents]) => {
      const c = categories.find((x) => x.id === id);
      return { id: c ? id : null, name: c?.name ?? "Sans catégorie", color: c?.color ?? "#9a9ca3", cents, share: all ? cents / all : 0 };
    })
    .sort((a, b) => b.cents - a.cents);
  if (rows.length <= max) return rows;
  const kept = rows.slice(0, max - 1);
  const rest = rows.slice(max - 1).reduce((n, r) => n + r.cents, 0);
  return [...kept, { id: "__other__", name: "Autres", color: "#9a9ca3", cents: rest, share: all ? rest / all : 0 }];
}

export interface MonthPoint extends MonthSummary {
  month: string;
  /** Running total of balances from the first month shown. */
  cumulative: number;
}

/** Totals for each month, and the running balance (savings) over them. */
export function monthSeries(months: string[], txns: Txn[], recurring: Recurring[], today: string): MonthPoint[] {
  let cumulative = 0;
  return months.map((month) => {
    const s = summarize(monthItems(month, txns, recurring, today).filter((t) => !t.upcoming));
    cumulative += s.balance;
    return { month, ...s, cumulative };
  });
}

/** Change against the previous value, as a signed percentage (null if no base). */
export function change(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export interface BudgetLine {
  category: FinCategory;
  spent: number;
  /** spent / budget (may exceed 1). */
  ratio: number;
  /** "ok" below 80 %, "near" up to 100 %, "over" past it. */
  state: "ok" | "near" | "over";
}

/** Categories with a budget and what the month's expenses used of it, most used first. */
export function budgets(items: Txn[], categories: FinCategory[]): BudgetLine[] {
  return categories
    .filter((c) => c.kind === "expense" && c.budgetCents && c.budgetCents > 0)
    .map((c) => {
      const spent = items.filter((t) => t.kind === "expense" && t.categoryId === c.id).reduce((n, t) => n + t.amountCents, 0);
      const ratio = spent / c.budgetCents!;
      return { category: c, spent, ratio, state: ratio > 1 ? "over" : ratio >= 0.8 ? "near" : "ok" } as BudgetLine;
    })
    .sort((a, b) => b.ratio - a.ratio);
}

/**
 * Expenses per category per month (stacked columns): the categories that
 * weigh most over the months keep their colour, the rest folds into "Autres".
 */
export function categoryMonths(months: string[], txns: Txn[], recurring: Recurring[], categories: FinCategory[], today: string, max = 7) {
  const perMonth = months.map((m) => monthItems(m, txns, recurring, today).filter((t) => t.kind === "expense" && !t.upcoming));
  const top = byCategory(perMonth.flat(), categories, "expense", max);
  const keptIds = new Set(top.filter((r) => r.id !== "__other__").map((r) => r.id));
  const series = top.map((r) => ({ key: r.id ?? "__none__", label: r.name, color: r.color }));
  const values: Record<string, number[]> = Object.fromEntries(series.map((s) => [s.key, months.map(() => 0)]));
  perMonth.forEach((items, i) => {
    for (const t of items) {
      const key = keptIds.has(t.categoryId) ? (t.categoryId ?? "__none__") : "__other__";
      if (values[key]) values[key][i] += t.amountCents;
    }
  });
  return { series, values };
}

/** Labels typed before, most frequent first, with the category they last had. */
export function labelMemory(txns: Txn[]): { label: string; kind: TxnKind; categoryId: string | null; count: number }[] {
  const seen = new Map<string, { label: string; kind: TxnKind; categoryId: string | null; count: number; day: string }>();
  for (const t of txns) {
    const key = t.label.trim().toLowerCase();
    if (!key || t.recurringId) continue;
    const s = seen.get(key);
    if (!s) seen.set(key, { label: t.label.trim(), kind: t.kind, categoryId: t.categoryId, count: 1, day: t.day });
    else {
      s.count++;
      if (t.day > s.day) Object.assign(s, { label: t.label.trim(), kind: t.kind, categoryId: t.categoryId, day: t.day });
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || b.day.localeCompare(a.day)).map(({ day: _d, ...r }) => r);
}

/** "2026-11-05" → "5 nov." */
export function shortDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}
