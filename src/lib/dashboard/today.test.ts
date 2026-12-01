import { describe, expect, it } from "vitest";
import { countdown, dayBar, itemState, nextItem, perDay } from "./today";
import type { AgendaEvent } from "../agenda/agenda";

const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m).toISOString();
const ev = (id: string, day: string, start: number | null, end: number | null, allDay = false): AgendaEvent => ({
  id, title: id, kind: start === null ? "memo" : "event", day, allDay,
  startAt: start === null ? null : day === "2026-12-01" ? at(start) : new Date(2026, 11, 2, start).toISOString(),
  endAt: end === null ? null : at(end), location: null, description: null, remindMinutes: null, remindedAt: null, noteId: null, projectId: null, habitId: null, habitSubId: null,
});
const now = new Date(2026, 11, 1, 16, 57);

describe("today home", () => {
  it("countdown", () => {
    expect(countdown(63)).toBe("dans 1 h 03");
    expect(countdown(12)).toBe("dans 12 min");
    expect(countdown(120)).toBe("dans 2 h");
    expect(countdown(0)).toBe("maintenant");
  });
  it("states of today's items", () => {
    expect(itemState(ev("a", "2026-12-01", 8, 10), now)).toBe("past");
    expect(itemState(ev("b", "2026-12-01", 14, 17), now)).toBe("live");
    expect(itemState(ev("c", "2026-12-01", 18, 19), now)).toBe("next");
  });
  it("next item: under way first, then the next timed one, then tomorrow", () => {
    const list = [ev("a", "2026-12-01", 8, 10), ev("c", "2026-12-01", 18, 19), ev("b", "2026-12-01", 14, 17)];
    expect(nextItem(list, now, "2026-12-01")).toMatchObject({ event: { id: "b" }, live: true, minutes: 0 });
    const later = [ev("c", "2026-12-01", 18, 19)];
    expect(nextItem(later, now, "2026-12-01")).toMatchObject({ event: { id: "c" }, minutes: 63, live: false });
    expect(nextItem([ev("t", "2026-12-02", 14, null)], now, "2026-12-01")?.event.id).toBe("t");
    expect(nextItem([ev("m", "2026-12-01", null, null, true)], now, "2026-12-01")?.event.id).toBe("m");
    expect(nextItem([], now, "2026-12-01")).toBeNull();
  });
  it("day bar and daily budget", () => {
    const b = dayBar([ev("b", "2026-12-01", 14, 17)], now);
    expect(b.now).toBeCloseTo((16 * 60 + 57 - 480) / 960);
    expect(b.spans[0].left).toBeCloseTo(0.375);
    expect(perDay(42751, "2026-12-01")).toBe(1379);
  });
});
