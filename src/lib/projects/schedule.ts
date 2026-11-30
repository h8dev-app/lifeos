/**
 * Backlog planning by day (pure, tested).
 *
 * - A story with a date goes on that day (several days if it needs more
 *   than the daily maximum), even if the day is already full: the day is
 *   then overloaded and shown as such.
 * - A story without a date goes, in the recommended order, into the first
 *   days that still have room, never before the stories it depends on.
 * - The daily maximum is the hours of user stories the user allows per day.
 */
import { addDays } from "../dates";
import type { Story } from "./backlog";

/** Hours of a working day, used to read "1 journée", "2 journées". */
export const DAY_HOURS = 7;

/** Estimate presets, in hours of work. */
export const ESTIMATES: { hours: number; label: string; short: string }[] = [
  { hours: 0.5, label: "30 minutes", short: "30 min" },
  { hours: 1, label: "1 heure", short: "1 h" },
  { hours: 2, label: "2 heures", short: "2 h" },
  { hours: 4, label: "Une demi-journée", short: "½ j" },
  { hours: 7, label: "Une journée", short: "1 j" },
  { hours: 14, label: "Deux journées", short: "2 j" },
  { hours: 21, label: "Trois journées", short: "3 j" },
  { hours: 35, label: "Une semaine", short: "1 sem" },
];

/** Length used for a story without estimate. */
export const UNESTIMATED_HOURS = 1;

/** 0.5 → "30 min", 3 → "3 h", 7 → "1 j", 10.5 → "1,5 j". */
export function formatHours(h: number | null): string {
  if (h === null || !(h > 0)) return "–";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < DAY_HOURS) return `${Math.round(h * 10) / 10} h`.replace(".", ",");
  return `${Math.round((h / DAY_HOURS) * 10) / 10} j`.replace(".", ",");
}

export interface ScheduleOptions {
  /** First day of the planning (YYYY-MM-DD), usually today. */
  start: string;
  /** Hours of user stories allowed per day. */
  maxPerDay: number;
  /** Count Saturdays and Sundays as working days. */
  weekends: boolean;
}

/** Part of a story placed on one day. */
export interface Segment {
  story: Story;
  hours: number;
  /** The story already started on an earlier day. */
  continued: boolean;
}

export interface Planned {
  story: Story;
  startDay: string;
  endDay: string;
  /** Placed by its own date (true) or automatically (false). */
  pinned: boolean;
  estimated: boolean;
  /** Its date is before the end of a story it depends on. */
  tooEarly: boolean;
}

export interface DayPlan {
  day: string;
  segments: Segment[];
  /** Hours planned this day. */
  hours: number;
}

export interface Schedule {
  items: Planned[];
  days: DayPlan[];
  /** Last day used, null when nothing is planned. */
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

const EPS = 1e-9;

/** Plan the open stories of `order` (recommended order) day by day. */
export function schedule(order: Story[], opts: ScheduleOptions): Schedule {
  const max = Math.max(0.5, opts.maxPerDay);
  const byDay = new Map<string, Segment[]>();
  const used = (d: string) => (byDay.get(d) ?? []).reduce((n, s) => n + s.hours, 0);
  const put = (d: string, seg: Segment) => byDay.set(d, [...(byDay.get(d) ?? []), seg]);
  const endOf = new Map<string, string>();
  const items: Planned[] = [];

  // Stories with a date first: they keep their day whatever the load.
  const pinned = order.filter((s) => s.startDate);
  const auto = order.filter((s) => !s.startDate);
  const first = nextWorkday(opts.start, opts.weekends);

  for (const story of pinned) {
    const estimated = !!story.estimateHours && story.estimateHours > 0;
    let left = estimated ? story.estimateHours! : UNESTIMATED_HOURS;
    let d = nextWorkday(story.startDate!, opts.weekends);
    const startDay = d;
    let continued = false;
    while (left > EPS) {
      const h = Math.min(left, max);
      put(d, { story, hours: h, continued });
      left -= h;
      continued = true;
      if (left > EPS) d = nextWorkday(addDays(d, 1), opts.weekends);
    }
    endOf.set(story.id, d);
    items.push({ story, startDay, endDay: d, pinned: true, estimated, tooEarly: false });
  }

  for (const story of auto) {
    const estimated = !!story.estimateHours && story.estimateHours > 0;
    let left = estimated ? story.estimateHours! : UNESTIMATED_HOURS;
    // Never before the stories it depends on (their last day is allowed).
    let d = story.dependsOn.reduce((acc, id) => {
      const e = endOf.get(id);
      return e && e > acc ? e : acc;
    }, first);
    d = nextWorkday(d, opts.weekends);
    let startDay: string | null = null;
    let continued = false;
    while (left > EPS) {
      const room = max - used(d);
      if (room > EPS) {
        const h = Math.min(left, room);
        put(d, { story, hours: h, continued });
        startDay ??= d;
        left -= h;
        continued = true;
      }
      if (left > EPS) d = nextWorkday(addDays(d, 1), opts.weekends);
    }
    endOf.set(story.id, d);
    items.push({ story, startDay: startDay!, endDay: d, pinned: false, estimated, tooEarly: false });
  }

  // A dated story placed before the end of one it depends on.
  for (const it of items) {
    it.tooEarly = it.pinned && it.story.dependsOn.some((id) => (endOf.get(id) ?? "") > it.startDay);
  }

  const lastDay = [...byDay.keys()].sort().pop() ?? null;
  const span = lastDay ? Math.max(5, workdaysBetween(first, lastDay, opts.weekends) + 3) : 5;
  const days = workdays(first, span, opts.weekends).map((day) => ({ day, segments: byDay.get(day) ?? [], hours: used(day) }));
  // Dated stories before today are still shown, on their day.
  const past = [...byDay.keys()].filter((d) => d < first).sort()
    .map((day) => ({ day, segments: byDay.get(day)!, hours: used(day) }));
  return {
    items: order.map((s) => items.find((p) => p.story.id === s.id)!),
    days: [...past, ...days],
    endDay: lastDay,
  };
}

function workdaysBetween(a: string, b: string, weekends: boolean): number {
  let n = 0;
  let d = a;
  while (d < b) {
    d = nextWorkday(addDays(d, 1), weekends);
    n++;
  }
  return n;
}

/** Days with more hours planned than allowed. */
export const overloadedDays = (s: Schedule, maxPerDay: number) =>
  s.days.filter((d) => d.hours > maxPerDay + 1e-6).map((d) => d.day);
