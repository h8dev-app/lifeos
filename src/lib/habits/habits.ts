/**
 * Habits (pure, tested). A habit (Sport) has sub-habits (Salle, Course…).
 * Doing one = +1: a click, a command (/sport salle, /salle), or an agenda
 * item linked to it, counted once it is over.
 */
import { ALL_DAY_REMIND_AT } from "../agenda/agenda";

export interface HabitSub {
  id: string;
  habitId: string;
  name: string;
}

export interface HabitRef {
  habitId: string;
  subId: string | null;
}

/** Lowercase, no accents, single spaces: "  Salle  de Sport " → "salle de sport". */
export const normName = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Habit an agenda title is about. `exact`: the whole title must be the
 * sub-habit or habit name ("Salle"); otherwise its first words may be
 * ("Salle avec Tom", "Course 10 km"). Sub-habits win over habits.
 */
export function matchTitle(
  title: string,
  habits: { id: string; name: string; slug: string }[],
  subs: HabitSub[],
  exact = false,
): HabitRef | null {
  const t = normName(title);
  if (!t) return null;
  const hit = (name: string) => {
    const n = normName(name);
    return !!n && (t === n || (!exact && t.startsWith(`${n} `)));
  };
  // Longest names first: "Salle de sport" before "Salle".
  const sub = [...subs].sort((a, b) => b.name.length - a.name.length).find((s) => hit(s.name));
  if (sub) return { habitId: sub.habitId, subId: sub.id };
  const h = habits.find((x) => hit(x.name) || hit(x.slug));
  return h ? { habitId: h.id, subId: null } : null;
}

export interface LinkedEvent {
  id: string;
  title: string;
  day: string;
  allDay: boolean;
  startAt: string | null;
  endAt: string | null;
  /** Explicit link: null = from the title, "" = counts for nothing. */
  habitId: string | null;
  habitSubId: string | null;
}

/** When an agenda item is over (ms): its end, else 1 h after its start, else the end of its day. */
export function eventOver(e: Pick<LinkedEvent, "day" | "allDay" | "startAt" | "endAt">): number {
  if (e.endAt) return Date.parse(e.endAt);
  if (e.startAt && !e.allDay) return Date.parse(e.startAt) + 60 * 60_000;
  const [y, m, d] = e.day.split("-").map(Number);
  return new Date(y, m - 1, d + 1).getTime();
}

/** The habit an agenda item counts for, if any. */
export function eventHabit(
  e: LinkedEvent,
  habits: { id: string; name: string; slug: string }[],
  subs: HabitSub[],
): HabitRef | null {
  if (e.habitId === "") return null;
  if (e.habitId) return habits.some((h) => h.id === e.habitId) ? { habitId: e.habitId, subId: e.habitSubId } : null;
  return matchTitle(e.title, habits, subs, true);
}

/**
 * Agenda items to count now: over, not more than `graceHours` ago (no
 * surprise backfill of old items), not counted yet.
 */
export function dueCheckins(
  events: LinkedEvent[],
  now: Date,
  counted: Set<string>,
  habits: { id: string; name: string; slug: string }[],
  subs: HabitSub[],
  graceHours = 48,
): { event: LinkedEvent; ref: HabitRef; at: string }[] {
  const out: { event: LinkedEvent; ref: HabitRef; at: string }[] = [];
  for (const e of events) {
    if (counted.has(eventKey(e.id))) continue;
    const over = eventOver(e);
    if (over > now.getTime() || now.getTime() - over > graceHours * 3_600_000) continue;
    const ref = eventHabit(e, habits, subs);
    if (!ref) continue;
    // Counted at its start (or at the reminder hour for all-day items).
    const at = e.startAt && !e.allDay ? e.startAt : (() => {
      const [y, m, d] = e.day.split("-").map(Number);
      return new Date(y, m - 1, d, 0, ALL_DAY_REMIND_AT).toISOString();
    })();
    out.push({ event: e, ref, at });
  }
  return out;
}

/** external_id of the entry made from an agenda item (one per item). */
export const eventKey = (eventId: string) => `event:${eventId}`;

export interface CountEntry {
  categoryId: string;
  subId: string | null;
  occurredAt: string;
}

/** Monday of the local week of `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const back = (date.getDay() + 6) % 7;
  const mon = new Date(y, m - 1, d - back);
  return `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, "0")}-${String(mon.getDate()).padStart(2, "0")}`;
}

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface HabitCounts {
  today: number;
  week: number;
  month: number;
  total: number;
  /** Per sub-habit id ("" = the habit itself), over the whole history given. */
  bySub: Map<string, number>;
}

/** Counts of one habit from its entries, for the day `today`. */
export function habitCounts(entries: CountEntry[], habitId: string, today: string): HabitCounts {
  const mine = entries.filter((e) => e.categoryId === habitId);
  const monday = weekStart(today);
  const month = today.slice(0, 7);
  const bySub = new Map<string, number>();
  let t = 0;
  let w = 0;
  let mo = 0;
  for (const e of mine) {
    const day = localDay(e.occurredAt);
    if (day === today) t++;
    if (day >= monday && day <= today) w++;
    if (day.startsWith(month)) mo++;
    bySub.set(e.subId ?? "", (bySub.get(e.subId ?? "") ?? 0) + 1);
  }
  return { today: t, week: w, month: mo, total: mine.length, bySub };
}

/**
 * First word of a habit command naming a sub-habit: "/sport salle 1h" →
 * Salle, the rest "1h" goes to the fields.
 */
export function subFromArgs(args: string, habitId: string, subs: HabitSub[]): { sub: HabitSub | null; rest: string } {
  const words = args.trim().split(/\s+/).filter(Boolean);
  const mine = subs.filter((s) => s.habitId === habitId).sort((a, b) => b.name.length - a.name.length);
  for (const s of mine) {
    const n = normName(s.name).split(" ");
    if (n.length && words.length >= n.length && normName(words.slice(0, n.length).join(" ")) === n.join(" ")) {
      return { sub: s, rest: words.slice(n.length).join(" ") };
    }
  }
  return { sub: null, rest: args.trim() };
}

/**
 * A habit command: "/sport salle 1h" (habit + sub-habit) or "/salle 1h"
 * (a sub-habit's own name). Returns the habit, sub-habit and the rest of
 * the words, or null when the command is not about a habit. Built-in
 * commands are checked before (see parseInput).
 */
export function resolveHabitCommand(
  text: string,
  habits: { id: string; slug: string; name: string }[],
  subs: HabitSub[],
): { habitId: string; sub: HabitSub | null; rest: string } | null {
  const m = text.trim().match(/^\/(\S+)\s*(.*)$/s);
  if (!m) return null;
  const head = normName(m[1]);
  const args = m[2] ?? "";
  const habit = habits.find((h) => normName(h.slug) === head || normName(h.name) === head
    || normName(h.slug) === head.replace(/s$/, "") || `${normName(h.slug)}s` === head);
  if (habit) return { habitId: habit.id, ...subFromArgs(args, habit.id, subs) };
  const sub = subs.find((s) => normName(s.name).replace(/ /g, "") === head.replace(/ /g, ""));
  return sub ? { habitId: sub.habitId, sub, rest: args.trim() } : null;
}
