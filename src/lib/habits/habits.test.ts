import { describe, expect, it } from "vitest";
import { dueCheckins, resolveHabitCommand, eventKey, eventOver, habitCounts, matchTitle, subFromArgs, weekStart, type HabitSub, type LinkedEvent } from "./habits";

const habits = [{ id: "sport", name: "Sport", slug: "sport" }, { id: "lect", name: "Lecture", slug: "lecture" }];
const subs: HabitSub[] = [
  { id: "salle", habitId: "sport", name: "Salle" },
  { id: "course", habitId: "sport", name: "Course" },
  { id: "salle2", habitId: "sport", name: "Salle de sport" },
];
const ev = (id: string, title: string, start: [number, number] | null, end: [number, number] | null, extra: Partial<LinkedEvent> = {}): LinkedEvent => ({
  id, title, day: "2026-12-01", allDay: !start,
  startAt: start ? new Date(2026, 11, 1, start[0], start[1]).toISOString() : null,
  endAt: end ? new Date(2026, 11, 1, end[0], end[1]).toISOString() : null,
  habitId: null, habitSubId: null, ...extra,
});

describe("habits", () => {
  it("matches titles to sub-habits first, accents and case ignored", () => {
    expect(matchTitle("Salle", habits, subs)).toEqual({ habitId: "sport", subId: "salle" });
    expect(matchTitle("salle de sport avec Tom", habits, subs)).toEqual({ habitId: "sport", subId: "salle2" });
    expect(matchTitle("Course 10 km", habits, subs)).toEqual({ habitId: "sport", subId: "course" });
    expect(matchTitle("lecture", habits, subs)).toEqual({ habitId: "lect", subId: null });
    expect(matchTitle("Salle B12 réunion", habits, subs, true)).toBeNull();
    expect(matchTitle("Réunion", habits, subs)).toBeNull();
  });

  it("an agenda item is over at its end, 1 h after its start, or at the end of its day", () => {
    expect(eventOver(ev("a", "x", [18, 0], [19, 30]))).toBe(new Date(2026, 11, 1, 19, 30).getTime());
    expect(eventOver(ev("a", "x", [18, 0], null))).toBe(new Date(2026, 11, 1, 19, 0).getTime());
    expect(eventOver(ev("a", "x", null, null))).toBe(new Date(2026, 11, 2).getTime());
  });

  it("counts passed linked items once, within 48 h", () => {
    const now = new Date(2026, 11, 1, 20, 0);
    const list = [
      ev("done", "Salle", [18, 0], [19, 30]),
      ev("later", "Salle", [21, 0], [22, 0]),
      ev("other", "Réunion", [8, 0], [9, 0]),
      ev("none", "Salle", [10, 0], [11, 0], { habitId: "" }),
      ev("explicit", "Footing", [12, 0], [13, 0], { habitId: "sport", habitSubId: "course" }),
      ev("counted", "Salle", [7, 0], [8, 0]),
    ];
    const due = dueCheckins(list, now, new Set([eventKey("counted")]), habits, subs);
    expect(due.map((d) => [d.event.id, d.ref.subId])).toEqual([["done", "salle"], ["explicit", "course"]]);
    expect(dueCheckins([ev("old", "Salle", [18, 0], [19, 0])], new Date(2026, 11, 4, 20, 0), new Set(), habits, subs)).toEqual([]);
  });

  it("weekly and per-sub counts", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30");
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    const e = (day: number, sub: string | null) => ({ categoryId: "sport", subId: sub, occurredAt: new Date(2026, 10, day, 12).toISOString() });
    const c = habitCounts([e(30, "salle"), e(29, "salle"), e(25, null), { ...e(30, null), categoryId: "lect" }], "sport", "2026-11-30");
    expect([c.today, c.week, c.month, c.total]).toEqual([1, 1, 3, 3]);
    expect(c.bySub.get("salle")).toBe(2);
    expect(c.bySub.get("")).toBe(1);
  });

  it("finds a sub-habit at the start of a command", () => {
    expect(subFromArgs("salle 1h", "sport", subs)).toEqual({ sub: subs[0], rest: "1h" });
    expect(subFromArgs("Salle de sport 45min", "sport", subs).sub?.id).toBe("salle2");
    expect(subFromArgs("vélo 20km", "sport", subs)).toEqual({ sub: null, rest: "vélo 20km" });
  });

  it("habit commands: /sport salle, /salle", () => {
    expect(resolveHabitCommand("/sport salle 1h", habits, subs)).toMatchObject({ habitId: "sport", sub: { id: "salle" }, rest: "1h" });
    expect(resolveHabitCommand("/salle 45min", habits, subs)).toMatchObject({ habitId: "sport", sub: { id: "salle" }, rest: "45min" });
    expect(resolveHabitCommand("/sport", habits, subs)).toMatchObject({ habitId: "sport", sub: null, rest: "" });
    expect(resolveHabitCommand("/rdv dentiste", habits, subs)).toBeNull();
  });
});
