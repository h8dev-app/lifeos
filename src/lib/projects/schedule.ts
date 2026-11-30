/**
 * Backlog planning (pure, tested): place the open user stories on a
 * timeline from their estimated hours and the time given to the project
 * each day. Stories follow the recommended order one after the other; a
 * story with its own start date runs in parallel and may stack on others
 * (shown as an overloaded day).
 */
import { addDays } from "../dates";
import type { Story } from "./backlog";

/** Hours of a working day, used to read "1 journée", "2 journées". */
export const DAY_HOURS = 7;

/** Estimate presets, in hours of work. */
export const ESTIMATES: { hours: number; label: string; short: string }[] = [
  { hours: 1, label: "1 heure", short: "1 h" },
  { hours: 2, label: "2 heures", short: "2 h" },
  { hours: 4, label: "Une demi-journée", short: "½ j" },
  { hours: 7, label: "Une journée", short: "1 j" },
  { hours: 14, label: "Deux journées", short: "2 j" },
  { hours: 21, label: "Trois journées", short: "3 j" },
  { hours: 35, label: "Une semaine", short: "1 sem" },
];

/** 3 → "3 h", 7 → "1 j", 10.5 → "1,5 j", 35 → "5 j". */
export function formatHours(h: number | null): string {
  if (h === null || !(h > 0)) return "–";
  if (h < DAY_HOURS) return `${Math.round(h * 10) / 10} h`.replace(".", ",");
  return `${Math.round((h / DAY_HOURS) * 10) / 10} j`.replace(".", ",");
}

export interface ScheduleOptions {
  /** First day of the planning (YYYY-MM-DD), usually today. */
  start: string;
  /** Hours given to the project each working day. */
  hoursPerDay: number;
  /** Count Saturdays and Sundays as working days. */
  weekends: boolean;
}

export interface Planned {
  story: Story;
  /** Position in working days from the first day (fractional). */
  start: number;
  end: number;
  /** Calendar days of the first and last working day used. */
  startDay: string;
  endDay: string;
  /** Row when stories overlap (0 = first). */
  lane: number;
  /** False when the story has no estimate (a default length is used). */
  estimated: boolean;
}

export interface Schedule {
  items: Planned[];
  /** Working days shown (calendar dates). */
  days: string[];
  /** Share of the day's hours planned, per working day (1 = full, above = too much at once). */
  load: number[];
  /** Last working day of the backlog, null when empty. */
  endDay: string | null;
}

const isWeekend = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return w === 0 || w === 6;
};

/** First working day on or after `day`. */
function nextWorkday(day: string, weekends: boolean): string {
  let d = day;
  while (!weekends && isWeekend(d)) d = addDays(d, 1);
  return d;
}

/** Working days from `start`, `count` of them. */
export function workdays(start: string, count: number, weekends: boolean): string[] {
  const out: string[] = [];
  let d = nextWorkday(start, weekends);
  while (out.length < count) {
    out.push(d);
    d = nextWorkday(addDays(d, 1), weekends);
  }
  return out;
}

/** Index of a calendar day among the working days from `start` (days before → 0). */
function workIndex(day: string, start: string, weekends: boolean): number {
  if (day <= start) return 0;
  let i = 0;
  let d = nextWorkday(start, weekends);
  while (d < day) {
    i++;
    d = nextWorkday(addDays(d, 1), weekends);
  }
  return i;
}

/**
 * Plan the stories of `order` (recommended order, open ones). Each story
 * starts after the end of the previous one and of its dependencies, unless
 * it has its own start date (then it may overlap others).
 */
export function schedule(order: Story[], opts: ScheduleOptions): Schedule {
  const perDay = Math.max(0.5, opts.hoursPerDay);
  const endOf = new Map<string, number>();
  const raw: Omit<Planned, "startDay" | "endDay" | "lane">[] = [];
  let cursor = 0;
  for (const story of order) {
    const estimated = story.estimateHours !== null && story.estimateHours > 0;
    const length = (estimated ? story.estimateHours! : perDay) / perDay;
    const depsEnd = Math.max(0, ...story.dependsOn.map((d) => endOf.get(d) ?? 0));
    let start: number;
    if (story.startDate) {
      start = Math.max(workIndex(story.startDate, opts.start, opts.weekends), depsEnd);
    } else {
      start = Math.max(cursor, depsEnd);
      cursor = start + length;
    }
    endOf.set(story.id, start + length);
    raw.push({ story, start, end: start + length, estimated });
  }

  const total = Math.max(5, Math.ceil(Math.max(0, ...raw.map((r) => r.end))) + 2);
  const days = workdays(opts.start, total, opts.weekends);
  const dayAt = (pos: number) => days[Math.min(days.length - 1, Math.max(0, Math.floor(pos)))];

  // Lanes: first free row, by start.
  const laneEnds: number[] = [];
  const items: Planned[] = [...raw]
    .sort((a, b) => a.start - b.start)
    .map((r) => {
      let lane = laneEnds.findIndex((e) => e <= r.start + 1e-9);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = r.end;
      return { ...r, lane, startDay: dayAt(r.start), endDay: dayAt(r.end - 1e-9) };
    });

  // Each story uses the whole daily time while it runs: a day is overloaded
  // only when stories really overlap (not when one ends and the next starts).
  const load = days.map((_, i) =>
    Math.round(items.reduce((sum, p) => sum + Math.max(0, Math.min(p.end, i + 1) - Math.max(p.start, i)), 0) * 100) / 100);
  const endDay = items.length ? dayAt(Math.max(...items.map((p) => p.end)) - 1e-9) : null;
  return { items: order.map((s) => items.find((p) => p.story.id === s.id)!), days, load, endDay };
}

/** Days where more than one story is in progress. */
export const overloadedDays = (s: Schedule) => s.days.filter((_, i) => s.load[i] > 1.001);
