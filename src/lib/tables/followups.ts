/**
 * Follow-ups of the tables (relances): one notification in the morning
 * for those due today or late, at most once a day.
 */
import { listColumns, listRows, listTables } from "../db/tables";
import { today } from "../dates";
import { notify } from "../notify";
import { dueFollowups, type Followup } from "./tables";
import { listDocs } from "../db/pro";
import { proReminders, type DeclareMode } from "../pro/pro";
import { app } from "../app.svelte";

/** Title and text of the morning notification. Pure, tested. */
export function followupMessage(due: Pick<Followup, "title" | "overdue">[]): { title: string; body: string } {
  const late = due.filter((d) => d.overdue).length;
  const names = due.slice(0, 3).map((d) => d.title).join(", ") + (due.length > 3 ? ` et ${due.length - 3} autre${due.length > 4 ? "s" : ""}` : "");
  const title = due.length === 1 ? `Relance : ${due[0].title}` : `${due.length} relances aujourd'hui`;
  const body = due.length === 1 ? (late ? "En retard" : "Prévue aujourd'hui") : `${names}${late ? ` · ${late} en retard` : ""}`;
  return { title, body };
}

const KEY = "lifeos.followupsNotified";
/** Not before 8:30, so it comes with the day. */
const FROM_MINUTES = 8 * 60 + 30;
let running = false;

export async function checkFollowups(style = "island"): Promise<void> {
  const now = new Date();
  const t = today(now);
  if (running || now.getHours() * 60 + now.getMinutes() < FROM_MINUTES) return;
  try {
    if (localStorage.getItem(KEY) === t) return;
  } catch {
    // No storage: at worst a second notification.
  }
  running = true;
  try {
    const [tables, columns, rows] = await Promise.all([listTables(), listColumns(), listRows()]);
    const due = dueFollowups(tables, columns, rows, t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      // Ignored (see above).
    }
    if (due.length) await notify({ ...followupMessage(due), icon: "bell", view: "dashboard" }, style);
    // Pro: late invoices, URSSAF / CFE deadlines within 3 days (each once).
    const s = app.settings;
    for (const r of proReminders(await listDocs(), t, s.proDeclare as DeclareMode, s.proCfe, s.proRate)) {
      const key = `lifeos.pro.${r.key}`;
      try {
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, "1");
      } catch {
        // No storage: reminded again tomorrow at worst.
      }
      await notify({ title: r.title, body: r.body, icon: "wallet", view: "finance" }, style);
    }
  } finally {
    running = false;
  }
}
