import { describe, expect, it } from "vitest";
import { formatHours, overloadedDays, schedule, workdays } from "./schedule";
import type { Story } from "./backlog";

let n = 0;
const s = (id: string, estimateHours: number | null, dependsOn: string[] = [], o: Partial<Story> = {}): Story => ({
  id, projectId: "p", number: ++n, title: id, story: null, criteria: null, priority: 2, estimateHours, startDate: null,
  category: null, status: "todo", position: n, dependsOn, ...o,
});

// Monday 30 nov. 2026, up to 3 h of stories per day.
const opts = { start: "2026-11-30", maxPerDay: 3, weekends: false };
const hoursOn = (r: ReturnType<typeof schedule>, day: string) => r.days.find((d) => d.day === day)?.hours ?? 0;
const idsOn = (r: ReturnType<typeof schedule>, day: string) => r.days.find((d) => d.day === day)?.segments.map((x) => x.story.id) ?? [];

describe("backlog planning by day", () => {
  it("formats hours and days", () => {
    expect(formatHours(0.5)).toBe("30 min");
    expect(formatHours(3)).toBe("3 h");
    expect(formatHours(7)).toBe("1 j");
    expect(formatHours(10.5)).toBe("1,5 j");
    expect(formatHours(null)).toBe("–");
  });

  it("working days skip week-ends unless asked", () => {
    expect(workdays("2026-12-04", 3, false)).toEqual(["2026-12-04", "2026-12-07", "2026-12-08"]);
    expect(workdays("2026-12-05", 2, true)).toEqual(["2026-12-05", "2026-12-06"]);
  });

  it("stories without a date fill each day up to the maximum", () => {
    const r = schedule([s("a", 1), s("b", 1), s("c", 1), s("d", 2)], opts);
    expect(idsOn(r, "2026-11-30")).toEqual(["a", "b", "c"]);
    expect(hoursOn(r, "2026-11-30")).toBe(3);
    expect(idsOn(r, "2026-12-01")).toEqual(["d"]);
    expect(r.items.map((p) => p.startDay)).toEqual(["2026-11-30", "2026-11-30", "2026-11-30", "2026-12-01"]);
    expect(overloadedDays(r, 3)).toEqual([]);
  });

  it("a long story continues on the next days", () => {
    const r = schedule([s("a", 2), s("b", 5)], opts);
    expect(r.days.slice(0, 3).map((d) => d.segments.map((x) => `${x.story.id}:${x.hours}${x.continued ? "+" : ""}`)))
      .toEqual([["a:2", "b:1"], ["b:3+"], ["b:1+"]]);
    expect(r.items[1]).toMatchObject({ startDay: "2026-11-30", endDay: "2026-12-02" });
    expect(r.endDay).toBe("2026-12-02");
  });

  it("a dated story keeps its day and can overload it", () => {
    const r = schedule([s("a", 2, [], { startDate: "2026-12-01" }), s("b", 2, [], { startDate: "2026-12-01" }), s("c", 1)], opts);
    expect(idsOn(r, "2026-12-01")).toEqual(["a", "b"]);
    expect(overloadedDays(r, 3)).toEqual(["2026-12-01"]);
    // The undated story uses free room: today.
    expect(idsOn(r, "2026-11-30")).toEqual(["c"]);
  });

  it("undated stories wait for their dependencies; a date before them is flagged", () => {
    const a = s("a", 3, [], { startDate: "2026-12-02" });
    const b = s("b", 1, ["a"]);
    const c = s("c", 1, ["a"], { startDate: "2026-11-30" });
    const r = schedule([a, b, c], opts);
    expect(r.items[1].startDay).toBe("2026-12-03"); // a fills the 2nd: b goes on the 3rd
    expect(r.items[2]).toMatchObject({ startDay: "2026-11-30", tooEarly: true });
  });

  it("week-ends are skipped; no estimate counts as one hour", () => {
    const r = schedule([s("a", null, [], { startDate: "2026-12-05" })], opts); // Saturday
    expect(r.items[0]).toMatchObject({ startDay: "2026-12-07", estimated: false });
    expect(hoursOn(r, "2026-12-07")).toBe(1);
  });
});
