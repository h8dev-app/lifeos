/**
 * Reminder loop: every 30 s while LifeOS runs (even hidden), notify agenda
 * items whose reminder time has come (island at the top of the screens, or
 * system notification, see lib/notify.ts).
 */
import { listEvents, markReminded } from "../db/events";
import { addDays, formatDay, today } from "../dates";
import { notify } from "../notify";
import { dueReminders, formatMinutes, minutesOf } from "./agenda";

export async function checkReminders(style = "island"): Promise<void> {
  // Yesterday → in 2 days covers "la veille" reminders and late ones.
  const t = today();
  const events = await listEvents(addDays(t, -1), addDays(t, 2));
  const due = dueReminders(events, new Date());
  for (const e of due) {
    const time = e.allDay || !e.startAt ? null : formatMinutes(minutesOf(e.startAt));
    const day = e.day === t ? null : formatDay(e.day);
    await notify({
      title: e.title,
      body: [e.kind === "memo" ? "Pense-bête" : "Rendez-vous", day, e.location].filter(Boolean).join(" · "),
      when: time ?? (e.day === t ? "aujourd'hui" : undefined),
      icon: e.kind === "memo" ? "pin" : "calendar",
      view: "agenda",
    }, style);
    await markReminded(e.id);
  }
}

export const REMINDER_INTERVAL_MS = 30_000;
