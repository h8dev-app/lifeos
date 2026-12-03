import { describe, expect, it } from "vitest";
import { clockText, elapsedMs, hourlyRate, hoursText, minutesOn, remainingMs, totalsByTarget, type WorkSession } from "./sessions";

const s = (more: Partial<WorkSession>): WorkSession => ({
  id: "s", label: "", targetKind: "project", targetId: "p", plannedMinutes: 25,
  startedAt: "2026-12-03T10:00:00.000Z", endedAt: "2026-12-03T10:25:00.000Z", ...more,
});
const NOW = Date.parse("2026-12-03T12:00:00.000Z");

describe("sessions", () => {
  it("times a session", () => {
    expect(elapsedMs(s({}), NOW)).toBe(25 * 60_000);
    expect(elapsedMs(s({ endedAt: null, startedAt: "2026-12-03T11:50:00.000Z" }), NOW)).toBe(10 * 60_000);
    expect(remainingMs(s({ endedAt: null, startedAt: "2026-12-03T11:50:00.000Z" }), NOW)).toBe(15 * 60_000);
    expect(remainingMs(s({ plannedMinutes: 0, endedAt: null }), NOW)).toBeNull();
    expect(clockText(24 * 60_000 + 59_400)).toBe("24:59");
    expect(clockText(3_723_000)).toBe("1:02:03");
    expect(hoursText(200)).toBe("3 h 20");
    expect(hoursText(45)).toBe("45 min");
    expect(hoursText(120)).toBe("2 h");
  });
  it("adds up per target and gives the hourly rate", () => {
    const list = [
      s({ id: "1" }),
      s({ id: "2", startedAt: "2026-12-02T09:00:00.000Z", endedAt: "2026-12-02T10:00:00.000Z" }),
      s({ id: "3", targetKind: "row", targetId: "dupont", startedAt: "2026-12-03T08:00:00.000Z", endedAt: "2026-12-03T08:50:00.000Z" }),
      s({ id: "4", targetKind: null, targetId: null, label: "Compta", startedAt: "2026-11-01T08:00:00.000Z" }),
    ];
    const t = totalsByTarget(list, "2026-12-01T00:00:00.000Z", "2026-12-08T00:00:00.000Z", NOW);
    expect(t.map((x) => [x.key, Math.round(x.minutes)])).toEqual([["project:p", 85], ["row:dupont", 50]]);
    expect(minutesOn(list, "project", "p", NOW)).toBe(85);
    expect(hourlyRate(120000, 600)).toBe(12000);
    expect(hourlyRate(120000, 10)).toBeNull();
    expect(hourlyRate(0, 600)).toBeNull();
  });
});
