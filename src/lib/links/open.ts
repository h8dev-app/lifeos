/** Open a linked item in its tab. */
import { app } from "../app.svelte";
import type { LinkItem } from "./links";

export function openItem(i: LinkItem): void {
  switch (i.kind) {
    case "task": app.openTaskId = i.id; app.view = "tasks"; break;
    case "table": app.openTable = { tableId: i.id }; app.view = "tables"; break;
    case "row": if (i.tableId) app.openTable = { tableId: i.tableId, rowId: i.id }; app.view = "tables"; break;
    case "goal": app.openGoalId = i.id; app.projectsTab = "goals"; app.view = "projects"; break;
    case "project": app.openProjectId = i.id; app.projectsTab = "projects"; app.view = "projects"; break;
    case "note": app.openNoteId = i.id; app.view = "notes"; break;
    case "event": if (i.day) app.openAgendaDay = i.day; app.view = "agenda"; break;
    case "habit": app.openHabitId = i.id; app.view = "habits"; break;
    case "idea": app.openIdeaId = i.id; app.projectsTab = "ideas"; app.view = "projects"; break;
  }
}
