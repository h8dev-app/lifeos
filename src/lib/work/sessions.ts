/**
 * Work sessions (focus): a timer on something (a project, a client, a
 * goal, a task), the time spent on each, and the real hourly rate where
 * money came in (paid invoices). Pure, tested.
 */
import type { LinkKind } from "../links/links";

export interface WorkSession {
  id: string;
  label: string;
  targetKind: LinkKind | null;
  targetId: string | null;
  /** 0 = open-ended. */
  plannedMinutes: number;
  startedAt: string;
  endedAt: string | null;
}

export const DURATIONS = [25, 50, 90, 0];

/** Milliseconds spent (until now while running). */
export const elapsedMs = (s: Pick<WorkSession, "startedAt" | "endedAt">, now: number) =>
  Math.max(0, (s.endedAt ? Date.parse(s.endedAt) : now) - Date.parse(s.startedAt));

/** Milliseconds left (null when open-ended). */
export const remainingMs = (s: Pick<WorkSession, "startedAt" | "endedAt" | "plannedMinutes">, now: number) =>
  s.plannedMinutes > 0 ? Math.max(0, s.plannedMinutes * 60_000 - elapsedMs(s, now)) : null;

/** "24:59", "1:02:03". */
export function clockText(ms: number): string {
  const t = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** "3 h 20", "45 min". */
export function hoursText(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
}

export const targetKey = (s: Pick<WorkSession, "targetKind" | "targetId" | "label">) =>
  s.targetKind && s.targetId ? `${s.targetKind}:${s.targetId}` : `label:${s.label.trim().toLowerCase() || "sans sujet"}`;

/** Minutes per target over [from, to) (ISO), the most first. */
export function totalsByTarget(sessions: WorkSession[], fromIso: string, toIso: string, now: number): { key: string; session: WorkSession; minutes: number }[] {
  const map = new Map<string, { key: string; session: WorkSession; minutes: number }>();
  for (const s of sessions) {
    if (s.startedAt < fromIso || s.startedAt >= toIso) continue;
    const key = targetKey(s);
    const cur = map.get(key) ?? { key, session: s, minutes: 0 };
    cur.minutes += elapsedMs(s, now) / 60_000;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes);
}

/** Minutes spent on one target, all time. */
export const minutesOn = (sessions: WorkSession[], kind: LinkKind, id: string, now: number) =>
  sessions.filter((s) => s.targetKind === kind && s.targetId === id).reduce((m, s) => m + elapsedMs(s, now) / 60_000, 0);

/** Cents per hour; null under 15 minutes or without money. */
export const hourlyRate = (cents: number, minutes: number) => (minutes >= 15 && cents > 0 ? Math.round(cents / (minutes / 60)) : null);
