/**
 * Short journal: the intention of the morning, the energy of the day
 * (1 to 5), a win. After a few weeks, what goes with good days: habits
 * done, work sessions. Pure, tested.
 */
export interface JournalDay {
  day: string;
  intention: string;
  energy: number | null;
  win: string;
}

export const ENERGY_LABELS = ["", "Épuisé", "Fatigué", "Moyen", "En forme", "Au top"];

export interface Insight {
  /** "Sport", "une séance de travail". */
  what: string;
  /** Mean energy on days with it, and without. */
  with: number;
  without: number;
  /** Days counted on each side. */
  n: [number, number];
}

const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * For each factor (a habit, work sessions…), the mean energy of the days
 * it happened and of the days it did not; kept when there are at least
 * `min` days on each side and the gap is 0.4 or more. Biggest gaps first.
 */
export function insights(days: JournalDay[], factors: { what: string; days: Set<string> }[], min = 4): Insight[] {
  const noted = days.filter((d) => d.energy !== null);
  const out: Insight[] = [];
  for (const f of factors) {
    const on = noted.filter((d) => f.days.has(d.day)).map((d) => d.energy!);
    const off = noted.filter((d) => !f.days.has(d.day)).map((d) => d.energy!);
    if (on.length < min || off.length < min) continue;
    const w = round1(mean(on));
    const wo = round1(mean(off));
    if (Math.abs(w - wo) >= 0.4) out.push({ what: f.what, with: w, without: wo, n: [on.length, off.length] });
  }
  return out.sort((a, b) => Math.abs(b.with - b.without) - Math.abs(a.with - a.without));
}

/** Mean energy of the last 7 noted days and of the 7 before (null when too few). */
export function energyTrend(days: JournalDay[], today: string): { now: number | null; before: number | null } {
  const noted = days.filter((d) => d.energy !== null && d.day <= today).sort((a, b) => b.day.localeCompare(a.day));
  const last = noted.slice(0, 7).map((d) => d.energy!);
  const prev = noted.slice(7, 14).map((d) => d.energy!);
  return { now: last.length >= 3 ? round1(mean(last)) : null, before: prev.length >= 3 ? round1(mean(prev)) : null };
}

/** Days in a row (ending today or yesterday) with something written. */
export function journalStreak(days: JournalDay[], today: string, addDays: (d: string, n: number) => string): number {
  const filled = new Set(days.filter((d) => d.intention.trim() || d.win.trim() || d.energy !== null).map((d) => d.day));
  let d = filled.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (filled.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
