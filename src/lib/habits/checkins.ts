/**
 * Agenda → habits: every 30 s (with the reminders), agenda items that are
 * over and count for a habit give it +1, once. A notification says so; the
 * +1 can be taken back (it is then never counted again).
 */
import { app, reloadEntries, say } from "../app.svelte";
import { listEvents } from "../db/events";
import { countEvent, countedEventKeys } from "../db/habits";
import { deleteEntry } from "../db/entries";
import { addDays, today } from "../dates";
import { formatMinutes, minutesOf } from "../agenda/agenda";
import { notify } from "../notify";
import { dueCheckins } from "./habits";

let running = false;

export async function checkAgendaHabits(style = "island"): Promise<void> {
  if (running) return;
  running = true;
  try {
    const habits = app.categories.filter((c) => !c.isSystem);
    if (!habits.length) return;
    const t = today();
    const events = await listEvents(addDays(t, -2), t);
    const due = dueCheckins(events, new Date(), await countedEventKeys(), habits, app.habitSubs);
    let changed = false;
    for (const d of due) {
      const id = await countEvent(d.event.id, d.ref.habitId, d.ref.subId, d.at, d.event.day);
      changed = true;
      if (!id) continue; // already noted by hand that day: linked, no second +1
      const habit = habits.find((h) => h.id === d.ref.habitId);
      const sub = app.habitSubs.find((s) => s.id === d.ref.subId);
      const name = `${habit?.name ?? "Habitude"}${sub ? ` › ${sub.name}` : ""}`;
      const when = d.event.startAt && !d.event.allDay ? ` de ${formatMinutes(minutesOf(d.event.startAt))}` : "";
      say(`${name} +1 (« ${d.event.title} »${when})`, "ok", {
        label: "Annuler", run: async () => { await deleteEntry(id); await reloadEntries(); },
      });
      await notify({ title: `${name} +1`, body: `« ${d.event.title} »${when} est passé`, icon: "flame", view: "dashboard" }, style);
    }
    if (changed) await reloadEntries();
  } finally {
    running = false;
  }
}
