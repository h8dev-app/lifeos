import { describe, expect, it } from "vitest";
import { formatHours, overloadedDays, schedule, workdays } from "./schedule";
import type { Story } from "./backlog";

let n = 0;
const s = (id: string, estimateHours: number | null, dependsOn: string[] = [], o: Partial<Story> = {}): Story => ({
  id, projectId: "p", number: ++n, title: id, story: null, criteria: null, priority: 2, estimateHours, startDate: null, category: null,
  status: "todo", position: n, dependsOn, ...o,
});

// Monday 30 nov. 2026.
const opts = { start: "2026-11-30", hoursPerDay: 2, weekends: false };

describe("backlog planning", () => {
  it("formats hours and days", () => {
    expect(formatHours(3)).toBe("3 h");
    expect(formatHours(7)).toBe("1 j");
    expect(formatHours(10.5)).toBe("1,5 j");
    expect(formatHours(null)).toBe("–");
  });

  it("working days skip week-ends unless asked", () => {
    expect(workdays("2026-12-04", 3, false)).toEqual(["2026-12-04", "2026-12-07", "2026-12-08"]); // Fri, Mon, Tue
    expect(workdays("2026-12-05", 2, true)).toEqual(["2026-12-05", "2026-12-06"]);
  });

  it("stories follow each other at the project's daily pace", () => {
    // 4 h then 7 h at 2 h/day: 2 days, then 3.5 days.
    const r = schedule([s("a", 4), s("b", 7)], opts);
    expect(r.items.map((p) => [p.start, p.end])).toEqual([[0, 2], [2, 5.5]]);
    expect(r.items[0].startDay).toBe("2026-11-30");
    expect(r.items[1].endDay).toBe("2026-12-07"); // 6th working day: Monday after the week-end
    expect(r.endDay).toBe("2026-12-07");
    expect(r.load.slice(0, 7)).toEqual([1, 1, 1, 1, 1, 0.5, 0]); // the 3rd day: end of a + start of b = 1
    expect(overloadedDays(r)).toEqual([]);
  });

  it("a story with its own start date runs in parallel and stacks", () => {
    const r = schedule([s("a", 8), s("b", 4, [], { startDate: "2026-12-01" })], opts);
    expect(r.items[1]).toMatchObject({ start: 1, end: 3, lane: 1 });
    expect(r.load.slice(0, 4)).toEqual([1, 2, 2, 1]);
    expect(overloadedDays(r)).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("dependencies push a pinned story later; no estimate = one day of the project", () => {
    const a = s("a", 6);
    const b = s("b", null, ["a"], { startDate: "2026-11-30" });
    const r = schedule([a, b], opts);
    expect(r.items[1]).toMatchObject({ start: 3, end: 4, estimated: false });
  });
});
