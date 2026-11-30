import { describe, expect, it } from "vitest";
import {
  goalMetrics, goalPct, goalStart, goalValue, legacyModules, moduleTitle, needsCourseUpgrade, normalizeModules, templateModules,
  upgradeToCourses, type Goal,
} from "./modules";
import type { Category } from "../types";

const sport: Category = {
  id: "s", slug: "sport", name: "Sport", icon: null, color: null, isSystem: false,
  schema: { fields: [
    { key: "activity", label: "Activité", type: "text", take: "rest" },
    { key: "distance_km", label: "Distance", type: "distance" },
    { key: "duration_min", label: "Durée", type: "duration" },
  ] },
};

describe("project modules", () => {
  it("older projects get the development set; templates are copies", () => {
    expect(normalizeModules(null)).toEqual(legacyModules());
    expect(legacyModules().map((m) => m.type)).toContain("github");
    const a = templateModules("sport");
    a[0].title = "x";
    expect(templateModules("sport")[0].title).toBeNull();
    expect(templateModules("empty")).toEqual([]);
  });

  it("titles: the user's, else the module's name", () => {
    expect(moduleTitle({ type: "milestones", title: "Étapes" })).toBe("Étapes");
    expect(moduleTitle({ type: "milestones", title: " " })).toBe("Jalons");
  });

  it("normalizes saved modules", () => {
    expect(normalizeModules([])).toEqual([]);
    const out = normalizeModules([
      { type: "tasks", title: " Séances " },
      { type: "tasks" }, // duplicate
      { type: "ghost" },
      { type: "goals", goals: [
        { id: "g1", label: "100 km", categoryId: "s", field: "distance_km", target: 100, period: "total" },
        { id: "g2", label: "bad", categoryId: "s", field: "x", target: -1 },
      ] },
      { type: "links", links: [{ label: "Plan", url: "https://ex.com/plan" }, { url: "javascript:alert(1)" }] },
      { type: "habits", categoryIds: ["s", 3] },
      { type: "backlog", hoursPerDay: 3, weekends: true },
    ]);
    expect(out.map((m) => m.type)).toEqual(["tasks", "goals", "links", "habits", "backlog"]);
    expect(out[4]).toMatchObject({ hoursPerDay: 3, weekends: true });
    expect(out[0].title).toBe("Séances");
    expect(out[1].goals).toHaveLength(1);
    expect(out[2].links).toEqual([{ label: "Plan", url: "https://ex.com/plan" }]);
    expect(out[3].categoryIds).toEqual(["s"]);
  });

  it("goal periods", () => {
    const now = new Date(2026, 10, 27, 15); // Friday 27 nov.
    const start = new Date(2026, 9, 1);
    expect(goalStart("week", now, start)).toEqual(new Date(2026, 10, 23));
    expect(goalStart("month", now, start)).toEqual(new Date(2026, 10, 1));
    expect(goalStart("total", now, start)).toBe(start);
  });

  it("goal values: sum of a field, or number of entries", () => {
    const e = (d: number, km: number) => ({ categoryId: "s", occurredAt: new Date(2026, 10, d).toISOString(), data: { distance_km: km } });
    const entries = [e(20, 5), e(24, 10.5), e(26, 4), { ...e(25, 99), categoryId: "other" }];
    const g: Goal = { id: "g", label: "100 km", categoryId: "s", field: "distance_km", target: 100, period: "total" };
    expect(goalValue(g, entries, new Date(2026, 10, 1))).toBe(19.5);
    expect(goalValue(g, entries, new Date(2026, 10, 23))).toBe(14.5);
    expect(goalValue({ ...g, field: "count" }, entries, new Date(2026, 10, 1))).toBe(3);
    expect(goalPct(19.5, 100)).toBe(20);
    expect(goalPct(150, 100)).toBe(100);
  });

  it("metrics a goal can follow", () => {
    expect(goalMetrics(sport)).toEqual([
      { field: "count", label: "Nombre de saisies", unit: "fois" },
      { field: "distance_km", label: "Distance", unit: "km" },
      { field: "duration_min", label: "Durée", unit: "min" },
    ]);
  });

  it("older course projects move to the binder and exams", () => {
    const old = normalizeModules([
      { type: "tasks", title: "Révisions" }, { type: "milestones", title: "Examens" }, { type: "agenda" },
      { type: "notes", title: "Cours" }, { type: "time", title: "Temps de travail" },
    ]);
    expect(needsCourseUpgrade(old)).toBe(true);
    const up = upgradeToCourses(old);
    expect(up.map((m) => `${m.type}:${m.title ?? ""}`)).toEqual(
      ["tasks:Révisions", "exams:", "agenda:", "binder:Cours", "time:Temps de travail"],
    );
    expect(needsCourseUpgrade(up)).toBe(false);
    expect(needsCourseUpgrade(templateModules("dev"))).toBe(false);
    // Only notes named "Cours": exams are added after the binder.
    expect(upgradeToCourses(normalizeModules([{ type: "notes", title: "Cours" }])).map((m) => m.type)).toEqual(["binder", "exams"]);
  });
});
