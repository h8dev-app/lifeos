import { describe, expect, it } from "vitest";
import { energyTrend, insights, journalStreak, type JournalDay } from "./journal";
import { addDays } from "../dates";

const d = (day: string, energy: number | null, win = ""): JournalDay => ({ day, intention: "", energy, win });

describe("journal", () => {
  const days = [
    d("2026-11-20", 4), d("2026-11-21", 5), d("2026-11-22", 4), d("2026-11-23", 5),
    d("2026-11-24", 2), d("2026-11-25", 3), d("2026-11-26", 2), d("2026-11-27", 3), d("2026-11-28", null),
  ];
  it("finds what goes with good days", () => {
    const sport = new Set(["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-28"]);
    const late = new Set(["2026-11-20", "2026-11-24", "2026-11-25", "2026-11-26"]);
    expect(insights(days, [{ what: "Sport", days: sport }, { what: "Coucher tard", days: late }])).toEqual([
      { what: "Sport", with: 4.5, without: 2.5, n: [4, 4] },
      { what: "Coucher tard", with: 2.8, without: 4.3, n: [4, 4] },
    ]);
    expect(insights(days.slice(0, 5), [{ what: "Sport", days: sport }])).toEqual([]);
  });
  it("gives the trend and the streak", () => {
    expect(energyTrend(days, "2026-11-28")).toEqual({ now: 3.4, before: null });
    expect(journalStreak([d("2026-12-02", 3), d("2026-12-01", null, "client signé"), d("2026-11-29", 4)], "2026-12-03", addDays)).toBe(2);
  });
});
