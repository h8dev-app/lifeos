import { describe, expect, it } from "vitest";
import { daysLeftLabel, formatGoalValue, goalPace, goalWindow, habitValue, incomeValue, neededRhythm, rhythmText, rowsValue, stepConversion, tasksValue, type LifeGoal } from "./goals";
import type { Row } from "../tables/tables";

const goal = (more: Partial<LifeGoal>): LifeGoal => ({
  id: "g", name: "G", metric: { kind: "manual", unit: "" }, target: 10, period: "total", startDay: "2026-12-01", dueDay: null,
  manualValue: 0, position: 0, parentId: null, why: "", ...more,
});
const day = (iso: string) => iso.slice(0, 10);

describe("goalWindow", () => {
  it("covers the week, month, year or the dates", () => {
    expect(goalWindow(goal({ period: "week" }), "2026-12-02")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(goalWindow(goal({ period: "month" }), "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(goalWindow(goal({ period: "year" }), "2026-12-02")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(goalWindow(goal({ dueDay: "2027-06-30" }), "2026-12-02")).toEqual({ from: "2026-12-01", to: "2027-06-30" });
  });
});

describe("goalPace", () => {
  const g = goal({ startDay: "2026-12-01", dueDay: "2026-12-10", target: 10 });
  it("compares to a steady pace", () => {
    expect(goalPace(g, 5, "2026-12-03")).toMatchObject({ pct: 50, status: "ahead", daysLeft: 7 });
    expect(goalPace(g, 3, "2026-12-04")).toMatchObject({ status: "ontrack" });
    expect(goalPace(g, 1, "2026-12-08")).toMatchObject({ status: "behind" });
    expect(goalPace(g, 10, "2026-12-08")).toMatchObject({ pct: 100, status: "done" });
    expect(goalPace(g, 4, "2026-12-12")).toMatchObject({ status: "missed", daysLeft: -2 });
  });
  it("is not late for a small target before a whole unit is due", () => {
    const one = goal({ startDay: "2026-12-02", dueDay: "2027-01-01", target: 1 });
    expect(goalPace(one, 0, "2026-12-03").status).toBe("ontrack");
    expect(goalPace(one, 0, "2026-12-31").status).toBe("ontrack");
    expect(goalPace(one, 0, "2027-01-01").status).toBe("behind");
    // First days of a period: never late.
    expect(goalPace(goal({ period: "month", target: 2000 }), 0, "2026-12-03").status).toBe("ontrack");
    expect(goalPace(goal({ period: "month", target: 2000 }), 0, "2026-12-10").status).toBe("behind");
  });
  it("has no pace without an end", () => {
    expect(goalPace(goal({ target: 10 }), 4, "2026-12-03")).toEqual({ pct: 40, status: "open", expected: null, daysLeft: null });
  });
  it("paces a week", () => {
    const w = goal({ period: "week", target: 3 });
    expect(goalPace(w, 2, "2026-12-02").status).toBe("ahead"); // Wednesday: 3 days of 7
    expect(goalPace(w, 1, "2026-12-02").status).toBe("ontrack");
    expect(goalPace(w, 0, "2026-12-05").status).toBe("behind");
  });
});

describe("values", () => {
  it("counts or sums habit entries", () => {
    const entries = [
      { categoryId: "sport", subId: "salle", occurredAt: "2026-12-01T18:00:00", data: { distance: 5 } },
      { categoryId: "sport", subId: null, occurredAt: "2026-12-02T18:00:00", data: { distance: 7.5 } },
      { categoryId: "sport", subId: "salle", occurredAt: "2026-11-20T18:00:00", data: {} },
      { categoryId: "cuisine", subId: null, occurredAt: "2026-12-01T18:00:00", data: {} },
    ];
    expect(habitValue(entries, { kind: "habit", habitId: "sport", subId: null, field: "count" }, "2026-12-01", "2026-12-31", day)).toBe(2);
    expect(habitValue(entries, { kind: "habit", habitId: "sport", subId: "salle", field: "count" }, "2026-11-01", "2026-12-31", day)).toBe(2);
    expect(habitValue(entries, { kind: "habit", habitId: "sport", subId: null, field: "distance" }, "2026-12-01", "2026-12-31", day)).toBe(12.5);
  });
  it("adds incomes and monthly incomes already come", () => {
    const txns = [
      { id: "1", kind: "income" as const, amountCents: 50000, day: "2026-12-01", label: "Site Dupont", categoryId: null, note: null },
      { id: "2", kind: "expense" as const, amountCents: 1000, day: "2026-12-01", label: "x", categoryId: null, note: null },
      { id: "3", kind: "income" as const, amountCents: 30000, day: "2026-12-20", label: "futur", categoryId: null, note: null },
    ];
    const rec = [{ id: "r", kind: "income" as const, label: "Bourse", amountCents: 20000, categoryId: null, dayOfMonth: 1, startMonth: "2026-01", endMonth: null }];
    expect(incomeValue(txns, rec, "2026-12-01", "2026-12-31", "2026-12-02")).toBe(700);
    expect(incomeValue([], rec, "2026-10-01", "2026-12-31", "2026-12-02")).toBe(600);
  });
  it("counts rows at a step, or sums their amount", () => {
    const row = (id: string, cells: Record<string, string>, missing = false): Row => ({ id, tableId: "crm", cells, sourceKey: null, missing, position: 0, createdAt: "", updatedAt: "" });
    const rows = [row("a", { s: "Signé", m: "1200" }), row("b", { s: "Signé", m: "800.5" }), row("c", { s: "Contacté", m: "300" }), row("d", { s: "Signé", m: "99" }, true)];
    expect(rowsValue(rows, { kind: "rows", tableId: "crm", columnId: "s", value: "Signé", sumColumnId: null })).toBe(2);
    expect(rowsValue(rows, { kind: "rows", tableId: "crm", columnId: "s", value: "Signé", sumColumnId: "m" })).toBe(2000.5);
    expect(rowsValue(rows, { kind: "rows", tableId: "crm", columnId: null, value: null, sumColumnId: null })).toBe(3);
  });
  it("counts tasks done", () => {
    const tasks = [{ doneAt: "2026-12-01T10:00:00Z", projectId: "p" }, { doneAt: "2026-11-01T10:00:00Z", projectId: "p" }, { doneAt: null, projectId: "p" }, { doneAt: "2026-12-02T10:00:00Z", projectId: null }];
    expect(tasksValue(tasks, "p", "2026-12-01", "2026-12-31", day)).toBe(1);
    expect(tasksValue(tasks, null, "2026-12-01", "2026-12-31", day)).toBe(2);
  });
});

describe("format", () => {
  it("formats values and days left", () => {
    expect(formatGoalValue(1200, true)).toBe("1 200 €");
    expect(formatGoalValue(12.5, false, "km")).toBe("12,5\u00a0km");
    expect(daysLeftLabel(0)).toBe("dernier jour");
    expect(daysLeftLabel(12)).toBe("encore 12 jours");
    expect(daysLeftLabel(-3)).toBe("fini depuis 3 j");
  });
});

describe("plan", () => {
  it("finds the pace needed", () => {
    expect(neededRhythm(8, 209)).toEqual({ amount: 1, per: "semaine", every: 4 });
    expect(neededRhythm(6, 13)).toEqual({ amount: 3, per: "semaine" });
    expect(neededRhythm(20, 9)).toEqual({ amount: 2, per: "jour" });
    expect(neededRhythm(1800, 28, true)).toEqual({ amount: 434, per: "semaine" });
    expect(neededRhythm(6000, 180, true)).toEqual({ amount: 1009, per: "mois" });
    expect(neededRhythm(0, 10)).toBeNull();
    expect(neededRhythm(3, null)).toBeNull();
    expect(rhythmText({ amount: 1, per: "semaine", every: 4 })).toBe("~1 toutes les 4 semaines");
    expect(rhythmText({ amount: 2.5, per: "semaine" }, false, "km")).toBe("~2,5 km par semaine");
  });
  it("measures the signing rate", () => {
    const row = (v: string, missing = false): Row => ({ id: v, tableId: "t", cells: { s: v }, sourceKey: null, missing, position: 0, createdAt: "", updatedAt: "" });
    const rows = [row("Signé"), row("Signé"), row("Perdu"), row("Perdu"), row("Perdu"), row("Contacté"), row("Signé", true)];
    expect(stepConversion(rows, "s", "Signé", ["Signé", "Perdu"])).toEqual({ won: 2, decided: 5, rate: 0.4 });
    expect(stepConversion(rows.slice(0, 2), "s", "Signé", ["Signé", "Perdu"]).rate).toBeNull();
  });
});
