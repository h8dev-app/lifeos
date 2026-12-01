/**
 * "Aujourd'hui" home (pure, tested): the next agenda item and its
 * countdown, where now and the day's appointments sit on a day bar, the
 * state of each item (past / live / to come), the week strip, the daily
 * budget.
 */
import type { AgendaEvent } from "../agenda/agenda";
import { ALL_DAY_REMIND_AT } from "../agenda/agenda";

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Start and end (minutes of its day); all-day items: their reminder hour, 1 h. */
export function span(e: Pick<AgendaEvent, "allDay" | "startAt" | "endAt">): { start: number; end: number } {
  if (e.allDay || !e.startAt) return { start: ALL_DAY_REMIND_AT, end: ALL_DAY_REMIND_AT + 60 };
  const s = new Date(e.startAt);
  const start = minutesOfDay(s);
  const end = e.endAt ? Math.max(start + 1, minutesOfDay(new Date(e.endAt)) || 24 * 60) : start + 60;
  return { start, end };
}

export type ItemState = "past" | "live" | "next";

/** Today's item compared with now. */
export function itemState(e: Pick<AgendaEvent, "allDay" | "startAt" | "endAt">, now: Date): ItemState {
  const m = minutesOfDay(now);
  const { start, end } = span(e);
  if (e.allDay || !e.startAt) return "next";
  return m >= end ? "past" : m >= start ? "live" : "next";
}

/** "dans 1 h 03", "dans 12 min", "maintenant". */
export function countdown(minutes: number): string {
  if (minutes <= 0) return "maintenant";
  if (minutes < 60) return `dans ${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h >= 24 ? `dans ${Math.round(h / 24)} j` : `dans ${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

/**
 * The item to show as "Prochain": the one under way, else the next one with
 * a time (today, then the next days), else today's first all-day memo.
 */
export function nextItem<T extends AgendaEvent>(events: T[], now: Date, today: string): { event: T; minutes: number; live: boolean } | null {
  const m = minutesOfDay(now);
  const timed = events
    .filter((e) => !e.allDay && e.startAt && (e.day > today || (e.day === today && span(e).end > m)))
    .sort((a, b) => a.day.localeCompare(b.day) || span(a).start - span(b).start);
  const e = timed[0];
  if (e) {
    const startMs = Date.parse(e.startAt!);
    const live = e.day === today && span(e).start <= m;
    return { event: e, minutes: live ? 0 : Math.max(1, Math.round((startMs - now.getTime()) / 60_000)), live };
  }
  const memo = events.find((x) => x.day === today && (x.allDay || !x.startAt));
  return memo ? { event: memo, minutes: 0, live: false } : null;
}

/** Positions on the day bar (from `from` h to `to` h), as fractions 0..1. */
export function dayBar(events: Pick<AgendaEvent, "allDay" | "startAt" | "endAt">[], now: Date, from = 8, to = 24) {
  const lo = from * 60;
  const len = (to - from) * 60;
  const f = (min: number) => Math.min(1, Math.max(0, (min - lo) / len));
  return {
    now: f(minutesOfDay(now)),
    spans: events.filter((e) => !e.allDay && e.startAt).map((e) => {
      const s = span(e);
      return { left: f(s.start), width: Math.max(0.01, f(s.end) - f(s.start)) };
    }),
  };
}

/** What can be spent per day until the end of the month (cents), today included. */
export function perDay(leftCents: number, today: string): number {
  const [y, m, d] = today.split("-").map(Number);
  const daysLeft = new Date(y, m, 0).getDate() - d + 1;
  return Math.floor(leftCents / Math.max(1, daysLeft));
}
