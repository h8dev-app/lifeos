import { describe, expect, it } from "vitest";
import {
  addMonths, budgets, byCategory, categoryMonths, change, labelMemory, daysInMonth, formatEuros, lastMonths, monthItems, monthlyFree, monthSeries, occurrences,
  parseEuros, summarize, type FinCategory, type Recurring, type Txn,
} from "./finance";

const cat = (id: string, name: string, budget: number | null = null): FinCategory => ({ id, name, color: "#000", kind: "expense", budgetCents: budget });
const txn = (id: string, kind: Txn["kind"], euros: number, day: string, categoryId: string | null = null): Txn =>
  ({ id, kind, amountCents: Math.round(euros * 100), day, label: id, categoryId, note: null });
const rec = (id: string, kind: Recurring["kind"], euros: number, dayOfMonth: number, startMonth = "2026-01", endMonth: string | null = null): Recurring =>
  ({ id, kind, label: id, amountCents: euros * 100, categoryId: null, dayOfMonth, startMonth, endMonth });

describe("finance", () => {
  it("amounts", () => {
    expect(parseEuros("12")).toBe(1200);
    expect(parseEuros("12,5")).toBe(1250);
    expect(parseEuros("1 234,56 €")).toBe(123456);
    expect(parseEuros("18.50€")).toBe(1850);
    expect(parseEuros("abc")).toBeNull();
    expect(parseEuros("0")).toBeNull();
    expect(parseEuros("1,234")).toBeNull();
    expect(formatEuros(123450)).toBe("1 234,50 €");
    expect(formatEuros(123450, true)).toBe("1 235 €");
  });

  it("months", () => {
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(daysInMonth("2026-02")).toBe(28);
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("monthly items count on their day, within their months", () => {
    const r = [rec("loyer", "expense", 450, 5), rec("salaire", "income", 1500, 31), rec("gym", "expense", 30, 10, "2026-12"), rec("old", "expense", 9, 1, "2026-01", "2026-10")];
    const nov = occurrences(r, "2026-11", "2026-11-20");
    expect(nov.map((t) => `${t.id}:${t.day}:${t.upcoming}`)).toEqual(["loyer@2026-11:2026-11-05:false", "salaire@2026-11:2026-11-30:true"]);
    expect(occurrences(r, "2026-02", "2026-03-01").find((t) => t.recurringId === "salaire")?.day).toBe("2026-02-28");
    expect(monthlyFree(r, "2026-12")).toBe(1500_00 - 450_00 - 30_00);
  });

  it("month summary: income, expenses, transfers, what is left, obligations to come", () => {
    const items = monthItems("2026-11", [
      txn("courses", "expense", 62.4, "2026-11-12"), txn("livret", "transfer", 200, "2026-11-15"), txn("ancien", "expense", 5, "2026-10-30"),
    ], [rec("salaire", "income", 1500, 1), rec("assurance", "expense", 40, 28)], "2026-11-20");
    expect(items.map((t) => t.label)).toEqual(["assurance", "livret", "courses", "salaire"]);
    expect(summarize(items)).toEqual({ income: 150000, expense: 10240, transfer: 20000, balance: 150000 - 10240 - 20000, upcoming: 4000 });
  });

  it("expenses by category, folded past the limit", () => {
    const cats = ["a", "b", "c", "d"].map((x) => cat(x, x.toUpperCase()));
    const items = [txn("1", "expense", 50, "2026-11-01", "a"), txn("2", "expense", 30, "2026-11-02", "b"), txn("3", "expense", 10, "2026-11-03", "c"),
      txn("4", "expense", 6, "2026-11-04", "d"), txn("5", "expense", 4, "2026-11-05", null), txn("6", "income", 999, "2026-11-05", "a")];
    const all = byCategory(items, cats);
    expect(all.map((r) => [r.name, r.cents])).toEqual([["A", 5000], ["B", 3000], ["C", 1000], ["D", 600], ["Sans catégorie", 400]]);
    expect(all[0].share).toBeCloseTo(0.5);
    const folded = byCategory(items, cats, "expense", 3);
    expect(folded.map((r) => [r.name, r.cents])).toEqual([["A", 5000], ["B", 3000], ["Autres", 2000]]);
  });

  it("series over time and running savings", () => {
    const s = monthSeries(["2026-10", "2026-11"], [txn("x", "expense", 100, "2026-10-03"), txn("y", "expense", 300, "2026-11-03")],
      [rec("salaire", "income", 1000, 1)], "2026-11-20");
    expect(s.map((p) => [p.month, p.income, p.expense, p.balance, p.cumulative])).toEqual([
      ["2026-10", 100000, 10000, 90000, 90000], ["2026-11", 100000, 30000, 70000, 160000],
    ]);
    expect(change(120, 100)).toBe(20);
    expect(change(5, 0)).toBeNull();
  });

  it("budgets: used share and state", () => {
    const cats = [cat("a", "A", 10000), cat("b", "B", 5000), cat("c", "C", 2000), cat("d", "D")];
    const items = [txn("1", "expense", 50, "2026-11-01", "a"), txn("2", "expense", 45, "2026-11-02", "b"), txn("3", "expense", 30, "2026-11-03", "c")];
    expect(budgets(items, cats).map((b) => [b.category.id, b.spent, b.state])).toEqual([["c", 3000, "over"], ["b", 4500, "near"], ["a", 5000, "ok"]]);
  });

  it("expenses per category per month, folded", () => {
    const cats = ["a", "b", "c"].map((x) => cat(x, x.toUpperCase()));
    const t = [txn("1", "expense", 50, "2026-10-01", "a"), txn("2", "expense", 30, "2026-11-02", "b"), txn("3", "expense", 10, "2026-11-03", "c"), txn("4", "expense", 5, "2026-11-04", null)];
    const r = categoryMonths(["2026-10", "2026-11"], t, [], cats, "2026-11-30", 3);
    expect(r.series.map((s) => s.label)).toEqual(["A", "B", "Autres"]);
    expect(r.values).toEqual({ a: [5000, 0], b: [0, 3000], __other__: [0, 1500] });
  });

  it("remembers labels and their last category", () => {
    const m = labelMemory([txn("Courses", "expense", 1, "2026-11-01", "a"), txn("courses ", "expense", 1, "2026-11-05", "b"), txn("Ciné", "expense", 1, "2026-11-02", "c")]);
    expect(m.map((x) => [x.label, x.categoryId, x.count])).toEqual([["courses", "b", 2], ["Ciné", "c", 1]]);
  });
});
