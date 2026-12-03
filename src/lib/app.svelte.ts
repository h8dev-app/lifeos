/**
 * Shared UI state (Svelte 5 runes in a module). Views read `app.*`
 * and call the reload functions after a change.
 */
import { listCategories } from "./db/categories";
import { entryDaysByCategory, listRecentEntries, type RecentEntry } from "./db/entries";
import { computeStreaks, type Streak } from "./stats/streaks";
import { today } from "./dates";
import { listTaskCategories, listTasks, type Task, type TaskCategory } from "./db/tasks";
import type { Category, EntryData } from "./types";
import { syncGithub, type GithubSyncState } from "./activity/sync";
import {
  DEFAULT_SETTINGS, isBlocksImported, loadDashboardLayout, loadScreenWidgets, loadSettings, markBlocksImported,
  saveScreenWidgets, type Settings,
} from "./settings";
import { countBlocks, listBlocks, saveBlockContent, saveLayout } from "./db/blocks";
import { defaultLayout, normalizeLayout, type Block, upgradeTodayColumn } from "./dashboard/layout";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { applyAppearance } from "./theme";
import { getDb } from "./db/client";
import { listGoals, listSubs } from "./db/habits";
import type { HabitSub } from "./habits/habits";
import { listMilestones, listProjects } from "./db/projects";
import type { Milestone, Project } from "./projects/projects";

export type View = "dashboard" | "tasks" | "projects" | "agenda" | "habits" | "tables" | "finance" | "notes" | "activity" | "claude" | "settings";

/** Entry proposed by the AI, waiting for the user's confirmation. */
export interface PendingEntry {
  categoryId: string;
  data: EntryData;
  occurredAt: string;
  text: string;
}
export type ToastKind = "ok" | "error" | "info";
/** A button in the toast, e.g. "Annuler" right after an action. */
export interface ToastAction { label: string; run: () => void | Promise<void> }

export const app = $state({
  view: "dashboard" as View,
  categories: [] as Category[],
  recent: [] as RecentEntry[],
  streaks: [] as Streak[],
  tasks: [] as Task[],
  taskCategories: [] as TaskCategory[],
  /** Note to open when the Notes view shows (set by `/note <titre>`). */
  openNoteId: null as string | null,
  toast: { message: "", kind: "info" as ToastKind, action: null as ToastAction | null },
  settings: { ...DEFAULT_SETTINGS } as Settings,
  pending: null as PendingEntry | null,
  aiBusy: false,
  /** Bumped when agenda items change, so views reload. */
  agendaVersion: 0,
  /** Bumped when finance operations change (commands), so the Finance view reloads. */
  financeVersion: 0,
  /** Bumped when table rows change elsewhere (follow-ups block, goals). */
  tablesVersion: 0,
  /** A quote or invoice to create when Finance › Pro opens (from a client form). */
  openDoc: null as { kind: "quote" | "invoice"; start?: Partial<import("./pro/pro").ProDoc>; docId?: string } | null,
  /** Finance sub-tab to show when Finance opens. */
  financeTab: null as string | null,
  /** Bumped when the journal changes. */
  journalVersion: 0,
  /** "Mon journal" dialog open. */
  journalOpen: false,
  /** Bumped when ideas change. */
  ideasVersion: 0,
  /** Bumped when work sessions change. */
  sessionsVersion: 0,
  /** Bumped when links between items change. */
  linksVersion: 0,
  /** Bumped when goals change (home block, Projets › Objectifs). */
  goalsVersion: 0,
  /** Part of the Projets tab shown: the projects or the goals. */
  projectsTab: "projects" as "projects" | "goals" | "ideas",
  /** Idea to show when Projets › Idées opens. */
  openIdeaId: null as string | null,
  /** A goal to create when Projets › Objectifs opens (from an idea), linked to `linkTo`. */
  goalDraft: null as { name: string; linkTo?: import("./links/links").LinkRef } | null,
  /** Goal whose plan to show when Projets › Objectifs opens. */
  openGoalId: null as string | null,
  /** Table (and row) to show when the Tableaux tab opens. */
  openTable: null as { tableId: string; rowId?: string } | null,
  /** Finance categories (names), for #autocompletion of /depense, /revenu. */
  financeCategories: [] as string[],
  /** Sub-habits (Sport › Salle…) and weekly goals, loaded with the habits. */
  habitSubs: [] as HabitSub[],
  habitGoals: new Map<string, number>(),
  /** Habit to show when the Habitudes view opens. */
  openHabitId: null as string | null,
  /** Note categories (folders), for #autocompletion. */
  noteFolders: [] as string[],
  /** /help dialog: null = closed, "" = all commands, "tache" = that command. */
  help: null as string | null,
  /** Last GitHub sync result, shown in Settings and Activity. */
  github: null as GithubSyncState,
  /** Claude panel: `session` changes to start a new terminal; `request` = start in that folder. */
  claude: { cwd: null as string | null, running: false, session: 0, opened: false, request: null as string | null },
  /** Home screen blocks (also read by Settings and the screen widgets). */
  blocks: defaultLayout() as Block[],
  projects: [] as Project[],
  milestones: [] as Milestone[],
  /** Project to open when the Projects view shows (set by /projet). */
  openProjectId: null as string | null,
  /** Task to open in the Tasks view (Ctrl+K palette). */
  openTaskId: null as string | null,
  /** Day to show when the Agenda view opens (Ctrl+K palette). */
  openAgendaDay: null as string | null,
  /** Bumped to open the Ctrl+K palette (shortcut, top bar button). */
  paletteRequest: 0,
  /** Ctrl held: tabs show their Ctrl+N key. */
  showKeys: false,
  /** Tasks view: show only this project ("" = all). */
  taskProjectFilter: "",
  /** Quick habit log dialog: undefined = closed, null = choose the habit, else that category. */
  quickEntry: undefined as string | null | undefined,
  /** Widgets pinned on the screen (see src-tauri/src/widgets.rs). */
  screenWidgets: [] as string[],
});

// ------------------------------------------------------------ home blocks

/**
 * Home blocks from SQLite. The first time, the layout saved by older
 * versions (settings.json) is imported, or the default one.
 */
export async function loadBlocks(): Promise<void> {
  if ((await countBlocks()) === 0 && !(await isBlocksImported())) {
    const raw = await loadDashboardLayout();
    await saveLayout(raw !== undefined && raw !== null ? normalizeLayout(raw) : defaultLayout());
    await markBlocksImported();
  }
  app.blocks = await listBlocks();
  // Home arranged by 0.23 and untouched since: roomier habits block.
  const upgraded = upgradeTodayColumn(app.blocks);
  if (upgraded) await saveBlocks(upgraded);
}

/** Save positions, sizes, order, added and removed blocks. A removed block pinned on the screen is unpinned. */
export async function saveBlocks(next: Block[]): Promise<void> {
  const gone = app.blocks.filter((b) => !next.some((n) => n.id === b.id)).map((b) => b.id);
  app.blocks = next;
  await guard(() => saveLayout($state.snapshot(next) as Block[]));
  for (const id of gone) if (app.screenWidgets.includes(id)) await toggleScreenWidget(id);
}

/** Save the title and options of one block (its settings, the post-it text). */
export async function saveBlock(b: Block): Promise<void> {
  app.blocks = app.blocks.map((x) => (x.id === b.id ? b : x));
  await guard(() => saveBlockContent(b.id, b.title, $state.snapshot(b.options) as Block["options"]));
}

// ------------------------------------------------------------ screen widgets

/** Pin or unpin a home block as a screen widget. */
export async function toggleScreenWidget(kind: string): Promise<void> {
  const on = !app.screenWidgets.includes(kind);
  await guard(async () => {
    await invoke(on ? "widget_open" : "widget_close", { kind });
    app.screenWidgets = on ? [...app.screenWidgets, kind] : app.screenWidgets.filter((k) => k !== kind);
    await saveScreenWidgets(app.screenWidgets);
    say(on ? "Widget épinglé : il reste à l'écran quand LifeOS est masqué." : "Widget retiré de l'écran.");
  });
}

/** At start-up: reopen the pinned widgets; follow the ones closed by their ✕. */
export async function restoreScreenWidgets(): Promise<void> {
  // Opening the database runs its migrations: done here first, never by a widget.
  await getDb();
  app.screenWidgets = await loadScreenWidgets();
  for (const kind of app.screenWidgets) invoke("widget_open", { kind }).catch((e) => console.error("widget", e));
  await listen<string>("widget://closed", (e) => {
    app.screenWidgets = app.screenWidgets.filter((k) => k !== e.payload);
    saveScreenWidgets(app.screenWidgets).catch(() => {});
  });
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * One-line feedback above the command bar. It goes away by itself (errors
 * stay longer); a progress message ("Analyse…") stays until replaced.
 */
export function say(message: string, kind: ToastKind = "info", action: ToastAction | null = null) {
  app.toast = { message, kind, action };
  clearTimeout(toastTimer);
  if (!message) return;
  const ms = message.endsWith("…") ? 60_000 : kind === "error" ? 8_000 : action ? 6_000 : 4_000;
  toastTimer = setTimeout(() => (app.toast = { message: "", kind: "info", action: null }), ms);
}

export async function reloadEntries() {
  const [categories, recent, days, subs, goals] = await Promise.all([
    listCategories(), listRecentEntries(10), entryDaysByCategory(), listSubs(), listGoals(),
  ]);
  app.habitSubs = subs;
  app.habitGoals = goals;
  app.categories = categories;
  app.recent = recent;
  app.streaks = computeStreaks(days, today());
}

export async function reloadTasks() {
  [app.tasks, app.taskCategories] = await Promise.all([listTasks(), listTaskCategories()]);
}

/** Run a DB action and show the error in the toast instead of failing silently. */
export async function guard<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    return await action();
  } catch (e) {
    say(`Erreur : ${e}`, "error");
    return undefined;
  }
}

/** Like guard, for actions without a result: true when it worked. */
export async function done(action: () => Promise<unknown>): Promise<boolean> {
  return (await guard(async () => { await action(); return true; })) === true;
}

export async function reloadSettings() {
  app.settings = await loadSettings();
  applyAppearance(app.settings);
}

/** One GitHub sync, result stored in `app.github`. Silent when no username. */
export async function runGithubSync(): Promise<void> {
  const user = app.settings.githubUser;
  if (!user) return;
  try {
    const { added } = await syncGithub(user);
    app.github = { at: new Date().toISOString(), added };
    if (added) await reloadEntries();
  } catch (e) {
    app.github = { at: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) };
  }
}

export async function reloadProjects() {
  const [projects, milestones] = await Promise.all([listProjects(), listMilestones()]);
  app.projects = projects;
  app.milestones = milestones;
}

export async function reloadNoteFolders() {
  const { listFolders } = await import("./db/notes");
  app.noteFolders = await listFolders();
}
