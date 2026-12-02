/**
 * Navigation tabs: which ones are shown and in what order (Réglages → Onglets).
 * Saved as a comma separated list of views. Pure, tested.
 */
import type { IconName } from "./iconNames";

export type TabView =
  | "dashboard" | "tasks" | "projects" | "agenda" | "habits" | "tables" | "finance" | "notes" | "activity" | "claude" | "settings";

export const ALL_TABS: { view: TabView; label: string; icon: IconName }[] = [
  { view: "dashboard", label: "Accueil", icon: "house" },
  { view: "tasks", label: "Tâches", icon: "list-checks" },
  { view: "projects", label: "Projets", icon: "briefcase" },
  { view: "agenda", label: "Agenda", icon: "calendar" },
  { view: "habits", label: "Habitudes", icon: "flame" },
  { view: "tables", label: "Tableaux", icon: "sheet" },
  { view: "finance", label: "Finance", icon: "wallet" },
  { view: "notes", label: "Notes", icon: "notebook-pen" },
  { view: "activity", label: "Activité", icon: "activity" },
  { view: "claude", label: "Claude", icon: "square-terminal" },
  { view: "settings", label: "Réglages", icon: "settings" },
];

export const DEFAULT_TABS = ALL_TABS.map((t) => t.view).join(",");

/**
 * Tabs added after the user may have saved a list: shown at their usual
 * place unless the saved list hides them ("!finance").
 */
const NEW_TABS: TabView[] = ["finance", "habits", "tables"];

/** Always shown: the home screen, and Réglages (to bring the others back). */
export const LOCKED_TABS: TabView[] = ["dashboard", "settings"];

const isTab = (v: string): v is TabView => ALL_TABS.some((t) => t.view === v);

/**
 * Saved list → visible tabs in order (unknown and duplicate names dropped,
 * locked ones added). "!view" = hidden; a tab newer than the list is shown.
 */
export function parseTabs(raw: string | null | undefined): TabView[] {
  const parts = (raw ?? DEFAULT_TABS).split(",").map((s) => s.trim()).filter(Boolean);
  const hidden = new Set(parts.filter((p) => p.startsWith("!")).map((p) => p.slice(1)));
  const out: TabView[] = [];
  for (const v of parts) {
    if (isTab(v) && !out.includes(v)) out.push(v);
  }
  const mentioned = new Set(parts.map((p) => p.replace(/^!/, "")));
  for (const v of NEW_TABS) {
    if (!mentioned.has(v) && !hidden.has(v)) {
      const order = ALL_TABS.map((t) => t.view);
      const after = order.slice(0, order.indexOf(v)).reverse().find((x) => out.includes(x));
      out.splice(after ? out.indexOf(after) + 1 : out.length, 0, v);
    }
  }
  if (!out.includes("dashboard")) out.unshift("dashboard");
  if (!out.includes("settings")) out.push("settings");
  return out;
}

/** Show or hide a tab (locked ones stay). Hidden tabs come back at their usual place. */
export function toggleTab(tabs: TabView[], view: TabView): TabView[] {
  if (LOCKED_TABS.includes(view)) return tabs;
  if (tabs.includes(view)) return tabs.filter((t) => t !== view);
  const order = ALL_TABS.map((t) => t.view);
  const next = [...tabs];
  const after = order.slice(0, order.indexOf(view)).reverse().find((v) => next.includes(v));
  next.splice(after ? next.indexOf(after) + 1 : 0, 0, view);
  return next;
}

/** Move a visible tab one place left (-1) or right (+1). */
export function moveTab(tabs: TabView[], view: TabView, dir: -1 | 1): TabView[] {
  const i = tabs.indexOf(view);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= tabs.length) return tabs;
  const next = [...tabs];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Visible tabs → saved list, hidden ones marked "!view" (so new tabs can be told apart). */
export function serializeTabs(visible: TabView[]): string {
  return [...visible, ...ALL_TABS.map((t) => t.view).filter((v) => !visible.includes(v)).map((v) => `!${v}`)].join(",");
}
