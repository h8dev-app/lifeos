<script lang="ts">
  import { notify } from "./lib/notify";
  import { isMonthArgs, monthFileName, monthFromArgs, monthName } from "./lib/review/month";
  import { autoMonthIfDue, generateMonthReview } from "./lib/review/generateMonth";
  import JournalDialog from "./components/home/JournalDialog.svelte";
  import { saveJournal } from "./lib/db/journal";
  import { ENERGY_LABELS } from "./lib/journal/journal";
  import { addIdea } from "./lib/db/ideas";
  import { openItem } from "./lib/links/open";
  import { focus, initFocus, startFocus } from "./lib/work/focus.svelte";
  import FocusDialog from "./components/work/FocusDialog.svelte";
  import { onMount } from "svelte";
  import CommandBar from "./components/CommandBar.svelte";
  import CategoryChips from "./components/CategoryChips.svelte";
  import Nav from "./components/Nav.svelte";
  import Toast from "./components/Toast.svelte";
  import Dashboard from "./views/Dashboard.svelte";
  import Tasks from "./views/Tasks.svelte";
  import Projects from "./views/Projects.svelte";
  import QuickEntry from "./components/QuickEntry.svelte";
  import Notes from "./views/Notes.svelte";
  import Settings from "./views/Settings.svelte";
  import Activity from "./views/Activity.svelte";
  import Claude from "./views/Claude.svelte";
  import Agenda from "./views/Agenda.svelte";
  import Finance from "./views/Finance.svelte";
  import HelpDialog from "./components/HelpDialog.svelte";
  import { allCommands } from "./lib/commands/registry";
  import { checkReminders, REMINDER_INTERVAL_MS } from "./lib/agenda/reminders";
  import { atMinutes, defaultReminder, formatMinutes, parseEventArgs, type EventKind } from "./lib/agenda/agenda";
  import { createEvent } from "./lib/db/events";
  import { GITHUB_POLL_MS } from "./lib/activity/sync";
  import { loadWallpaper } from "./lib/wallpaper";
  import { autoReviewDue, autoReviewIfDue, generateReview, weekFromArgs, type ReviewResult } from "./lib/review/generate";
  import EntryPreview from "./components/EntryPreview.svelte";
  import { getProvider } from "./lib/ai/registry";
  import {
    app, guard, loadBlocks, reloadEntries, reloadNoteFolders, reloadProjects, reloadSettings, reloadTasks, restoreScreenWidgets, runGithubSync, say,
    type View,
  } from "./lib/app.svelte";
  import { createProject } from "./lib/db/projects";
  import { findProject, type Project } from "./lib/projects/projects";
  import { templateModules } from "./lib/projects/modules";
  import { listen } from "@tauri-apps/api/event";
  import { closeOverlay, consumeEscape, onOverlayShown, setupFlushOnHide, setupOverlayAnimation } from "./lib/overlay";
  import { trackGlassPointer } from "./lib/ui/glass";
  import { createCategory } from "./lib/db/categories";
  import { addEntry, deleteEntry } from "./lib/db/entries";
  import { addTask, ensureTaskCategory } from "./lib/db/tasks";
  import { priorityOf } from "./lib/tasks/board";
  import { createFolder, createNote, noteFileExists } from "./lib/db/notes";
  import { reviewFileName } from "./lib/review/week";
  import { parseNoteArgs } from "./lib/notes/markdown";
  import { parseCatArgs, parseInput } from "./lib/parsing/slash";
  import { parseTaskArgs } from "./lib/parsing/task";
  import { entryToast, formatEntryData } from "./lib/format";
  import { formatDay, parseDateWord, today } from "./lib/dates";
  import { parseTabs } from "./lib/ui/tabs";
  import { matchTitle, resolveHabitCommand } from "./lib/habits/habits";
  import { checkAgendaHabits } from "./lib/habits/checkins";
  import { checkFollowups } from "./lib/tables/followups";
  import Habits from "./views/Habits.svelte";
  import Tables from "./views/Tables.svelte";
  import type { PaletteAction } from "./lib/commands/palette";
  import { backupNow } from "./lib/backup";
  import Scene from "./components/scenes/Scene.svelte";
  import { effectiveBackground, sceneOf } from "./lib/theme";
  import { addTxn, ensureFinCategory, listFinCategories } from "./lib/db/finance";
  import { parseMoneyArgs } from "./lib/finance/command";
  import { formatEuros, type TxnKind } from "./lib/finance/finance";

  let bar: CommandBar;
  /** Illustrated background of the ambiance, when "Décor de l'ambiance" is chosen. */
  const scene = $derived(
    effectiveBackground(app.settings.backgroundMode, app.settings.theme) === "scene" ? sceneOf(app.settings.theme) : null,
  );
  const commands = $derived(allCommands(app.categories, app.habitSubs));
  const tokenData = $derived({
    taskCategories: app.taskCategories.map((c) => c.name),
    noteFolders: app.noteFolders,
    projects: app.projects.map((p) => ({ slug: p.slug, name: p.name })),
    financeCategories: app.financeCategories,
  });

  async function handle(text: string): Promise<boolean> {
    // Habit with a sub-habit: "/sport salle 1h" or "/salle 1h" (not a built-in command).
    const first = parseInput(text, app.categories);
    const hc = first.kind === "builtin" ? null : resolveHabitCommand(text, app.categories.filter((c) => !c.isSystem), app.habitSubs);
    const hcCat = hc ? app.categories.find((c) => c.id === hc.habitId) : undefined;
    const r = hc && hcCat ? parseInput(`/${hcCat.slug} ${hc.rest}`, app.categories) : first;
    const ok = await guard(async (): Promise<boolean> => {
      switch (r.kind) {
        case "entry": {
          const sub = hc?.sub ?? null;
          const id = await addEntry(r.category.id, r.data, "manual", undefined, sub?.id ?? null);
          const details = formatEntryData(r.category, r.data);
          say(`${r.category.name}${sub ? ` › ${sub.name}` : ""} +1${details ? ` (${details})` : ""}`, "ok", {
            label: "Annuler", run: async () => { await deleteEntry(id); await reloadEntries(); },
          });
          await reloadEntries();
          return true;
        }
        case "builtin":
          switch (r.command) {
            case "cat": return handleCat(r.args);
            case "tache": return handleTask(r.args);
            case "note": return handleNote(r.args);
            case "claude": return handleClaude(r.args);
            case "bilan": return handleReview(r.args);
            case "projet":
            case "projets": return handleProject(r.args);
            case "rdv": return handleEvent(r.args, "event");
            case "depense": return handleMoney(r.args, "expense");
            case "revenu": return handleMoney(r.args, "income");
            case "virement": return handleMoney(r.args, "transfer");
            case "memo": return handleEvent(r.args, "memo");
            case "focus":
            case "seance": return handleFocus(r.args);
            case "intention":
            case "victoire":
            case "energie": return handleJournal(r.command, r.args);
            case "idee": {
              const t = r.args.trim();
              if (!t) { app.projectsTab = "ideas"; app.view = "projects"; return true; }
              await addIdea(t);
              app.ideasVersion++;
              say("Idée notée (Projets › Idées).", "ok", { label: "Voir", run: () => { app.projectsTab = "ideas"; app.view = "projects"; } });
              return true;
            }
            case "help":
            case "aide":
              app.help = r.args.trim().replace(/^\//, "");
              return true;
          }
          return false;
        case "freetext":
          return handleFreeText(r.text);
        case "error":
          say(r.message, "error");
          return false;
      }
    });
    return ok ?? false;
  }

  /** `/intention …`, `/victoire …`, `/energie 4`: today's journal. */
  async function handleJournal(cmd: "intention" | "victoire" | "energie", args: string): Promise<boolean> {
    const a = args.trim();
    const t = today();
    if (cmd === "energie") {
      const n = Number(a);
      if (!Number.isInteger(n) || n < 1 || n > 5) { say("Énergie de 1 (épuisé) à 5 (au top) : /energie 4", "error"); return false; }
      await saveJournal(t, { energy: n });
      say(`Énergie du jour : ${n}/5 (${ENERGY_LABELS[n].toLowerCase()}).`, "ok");
    } else {
      if (!a) { app.journalOpen = true; return true; }
      await saveJournal(t, cmd === "intention" ? { intention: a } : { win: a });
      say(cmd === "intention" ? "Intention du jour notée." : "Victoire notée.", "ok");
    }
    app.journalVersion++;
    return true;
  }

  /** `/focus` (dialog), `/focus 50 Maquette Dupont`: a work session. */
  async function handleFocus(args: string): Promise<boolean> {
    const a = args.trim();
    if (!a) { focus.dialog = true; return true; }
    const m = a.match(/^(\d{1,3})\s*(?:min)?\s*(.*)$/i);
    const minutes = m ? Math.min(240, Number(m[1])) : 50;
    const label = m ? m[2] : a;
    await startFocus({ item: null, label, minutes, quiet: true, music: false });
    say(`Séance de ${minutes} min : ${label || "c'est parti"}.`, "ok");
    return true;
  }

  /** `/depense 12,50 courses #Alimentation @hier`, `/revenu …`, `/virement 200 Livret A`. */
  async function handleMoney(args: string, kind: TxnKind): Promise<boolean> {
    const r = parseMoneyArgs(args);
    if ("error" in r) { say(r.error, "error"); return false; }
    let categoryId: string | null = null;
    let label = r.label;
    if (r.category && kind !== "transfer") categoryId = await ensureFinCategory(r.category, kind);
    // A transfer has no category: "#Livret_A" is where it went.
    if (r.category && kind === "transfer" && !label) label = r.category;
    await addTxn({ kind, amountCents: r.amountCents, day: r.day, label, categoryId, note: null });
    app.financeVersion++;
    const what = kind === "expense" ? "Dépense" : kind === "income" ? "Revenu" : "Virement";
    say(`${what} notée : ${formatEuros(r.amountCents)}${label ? ` · ${label}` : ""}${r.category && kind !== "transfer" ? ` (${r.category})` : ""}${r.day !== today() ? ` · ${formatDay(r.day)}` : ""}`, "ok");
    return true;
  }

  /** Free text → AI → preview. Saved only after confirmation. */
  async function handleFreeText(text: string): Promise<boolean> {
    if (app.aiBusy) return false;
    const provider = getProvider(app.settings);
    const status = await provider.status();
    if (!status.ok) {
      say(`Texte libre indisponible : ${status.reason} Les commandes /… marchent toujours.`, "error");
      return false;
    }
    app.aiBusy = true;
    say(`Analyse par ${provider.label}…`);
    try {
      const r = await provider.parseEntry(text, app.categories);
      if (r.kind === "none") { say("L'IA n'a rien trouvé à enregistrer dans cette phrase.", "error"); return false; }
      if (r.kind === "error") { say(r.message, "error"); return false; }
      app.pending = { categoryId: r.category.id, data: r.data, occurredAt: r.occurredAt, text };
      say("");
      return true;
    } finally {
      app.aiBusy = false;
    }
  }

  async function confirmPending() {
    const p = app.pending;
    if (!p) return;
    const category = app.categories.find((c) => c.id === p.categoryId);
    await guard(async () => {
      await addEntry(p.categoryId, p.data, "ai", p.occurredAt);
      app.pending = null;
      await reloadEntries();
      if (category) say(entryToast(category, p.data), "ok");
    });
    bar.focus();
  }

  function cancelPending() {
    app.pending = null;
    say("Entrée annulée.");
    bar.focus();
  }

  /** `/claude [dossier]`: open the panel and start claude there (one session at a time). */
  function handleClaude(args: string): boolean {
    app.claude.opened = true;
    app.view = "claude";
    if (app.claude.running) {
      if (args.trim()) say(`Une session tourne déjà dans ${app.claude.cwd ?? "~/projets"}. Ferme-la pour changer de dossier.`);
      return true;
    }
    app.claude.cwd = args.trim() || null;
    app.claude.session++;
    app.claude.running = true;
    say("");
    return true;
  }

  /** `+mot` → project, or an error toast (undefined). null when no `+`. */
  function projectOf(word: string | null): Project | null | undefined {
    if (!word) return null;
    const p = findProject(word, app.projects);
    if (!p) say(`Projet « ${word} » inconnu. Crée-le avec /projet ${word}`, "error");
    return p;
  }

  /** `/projet` opens the list; `/projet <nom> [@date]` opens it, or creates it. */
  async function handleProject(args: string): Promise<boolean> {
    const words = args.trim().split(/\s+/).filter(Boolean);
    const dateWord = words.find((w) => w.startsWith("@") && w.length > 1);
    const name = words.filter((w) => w !== dateWord).join(" ");
    if (!name) { app.view = "projects"; return true; }
    const existing = findProject(name, app.projects) ?? app.projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      app.openProjectId = existing.id;
      app.view = "projects";
      return true;
    }
    const dueDate = dateWord ? parseDateWord(dateWord.slice(1)) : null;
    if (dateWord && !dueDate) { say(`Date « ${dateWord} » non comprise (ex. @31/12).`, "error"); return false; }
    const notesFolder = await createFolder(name).catch(() => null);
    // Quick creation: the general-purpose modules; "Modifier" changes them.
    const p = await createProject({ name, dueDate, notesFolder, modules: templateModules("perso") });
    await Promise.all([reloadProjects(), reloadNoteFolders()]);
    app.openProjectId = p.id;
    app.view = "projects";
    say(`Projet « ${p.name} » créé. Ajoute-lui des tâches avec /tache … +${p.slug}`, "ok");
    return true;
  }

  async function handleTask(args: string): Promise<boolean> {
    const parsed = parseTaskArgs(args);
    if ("error" in parsed) { say(parsed.error, "error"); return false; }
    const project = projectOf(parsed.project);
    if (project === undefined) return false;
    const categoryId = parsed.category ? await ensureTaskCategory(parsed.category) : null;
    await addTask({ title: parsed.title, dueDate: parsed.dueDate, categoryId, priority: parsed.priority ?? 2, projectId: project?.id ?? null });
    await reloadTasks();
    const bits = [
      project && `+${project.slug}`,
      parsed.category && `#${parsed.category}`,
      parsed.priority && priorityOf(parsed.priority).label.toLowerCase(),
      parsed.dueDate && `échéance ${formatDay(parsed.dueDate)}`,
    ].filter(Boolean);
    say(`Tâche ajoutée${bits.length ? ` (${bits.join(", ")})` : ""}.`, "ok");
    return true;
  }

  /** "Salle 19h" → counts for Sport › Salle once over (shown and changeable in the item). */
  function linkFromTitle(title: string): { habitId: string | null; habitSubId: string | null } {
    const ref = matchTitle(title, app.categories.filter((c) => !c.isSystem), app.habitSubs);
    return ref ? { habitId: ref.habitId, habitSubId: ref.subId } : { habitId: null, habitSubId: null };
  }

  /** `/note` opens the Notes view; `/note <titre>` creates the note and opens it. */
  /** `/rdv Dentiste @demain 14h30 *Lieu` · `/memo payer le loyer @vendredi [9h]` */
  async function handleEvent(args: string, kind: EventKind): Promise<boolean> {
    const p = parseEventArgs(args, kind);
    if ("error" in p) { say(p.error, "error"); return false; }
    const project = projectOf(p.project);
    if (project === undefined) return false;
    await createEvent({
      title: p.title, kind, day: p.day, allDay: p.allDay,
      startAt: p.start !== null ? atMinutes(p.day, p.start) : null,
      endAt: p.end !== null ? atMinutes(p.day, p.end) : null,
      location: p.location, description: null, remindMinutes: defaultReminder(kind), noteId: null,
      projectId: project?.id ?? null,
      ...linkFromTitle(p.title),
    });
    app.agendaVersion++;
    const when = `${formatDay(p.day)}${p.start !== null ? ` à ${formatMinutes(p.start)}` : ""}`;
    say(`${kind === "memo" ? "Pense-bête" : "Rendez-vous"} « ${p.title} » ${when}.`, "ok");
    return true;
  }

  let reviewBusy = false;

  function openReview(r: ReviewResult, prefix: string) {
    app.openNoteId = r.note.id;
    app.view = "notes";
    say(r.ai ? `${prefix}` : `${prefix} (chiffres seulement, IA indisponible : ${r.reason})`, r.ai ? "ok" : "error");
  }

  /** `/bilan` (this week) or `/bilan -1` (last week): generate and open the note. */
  async function handleReview(args: string): Promise<boolean> {
    if (isMonthArgs(args)) return handleMonthReview(args);
    const week = weekFromArgs(args);
    if (!week) { say("Usage : /bilan (cette semaine) ou /bilan -1 (semaine dernière).", "error"); return false; }
    if (reviewBusy) return false;
    reviewBusy = true;
    say(`Bilan de la semaine ${week.number} en cours de rédaction…`);
    try {
      const existed = await noteFileExists(reviewFileName(week));
      openReview(await generateReview(week), `Bilan semaine ${week.number} enregistré dans Notes${existed ? " (l'ancienne version est dans la corbeille des notes)" : ""}.`);
      return true;
    } finally {
      reviewBusy = false;
    }
  }

  /** `/bilan mois` (this month so far), `/bilan mois -1`, `/bilan novembre`. */
  async function handleMonthReview(args: string): Promise<boolean> {
    const m = monthFromArgs(args);
    if (!m) { say("Usage : /bilan mois, /bilan mois -1 ou /bilan novembre.", "error"); return false; }
    if (reviewBusy) return false;
    reviewBusy = true;
    say(`Bilan de ${monthName(m)} en cours de rédaction…`);
    try {
      const existed = await noteFileExists(monthFileName(m));
      openReview(await generateMonthReview(m), `Bilan de ${monthName(m)} enregistré dans Notes${existed ? " (l'ancienne version est dans la corbeille des notes)" : ""}.`);
      return true;
    } finally {
      reviewBusy = false;
    }
  }

  /** From Monday: last week's review, once, without asking. */
  let cloudReviewAsked = false;
  async function autoReview() {
    if (!app.settings.weeklyReviewAuto || reviewBusy) return;
    // Nothing leaves the computer without consent: with a cloud AI, the
    // automatic review needs the box ticked in Réglages (/bilan stays manual).
    if (app.settings.aiProvider !== "ollama" && !app.settings.reviewCloudConsent) {
      if (!cloudReviewAsked) {
        cloudReviewAsked = true;
        if (await autoReviewDue()) say("Bilan automatique en attente : autorise l'envoi à l'IA dans Réglages → Bilan hebdomadaire, ou tape /bilan -1.", "info");
      }
      return;
    }
    reviewBusy = true;
    try {
      const r = await autoReviewIfDue();
      const key = parseTabs(app.settings.tabs).indexOf("notes") + 1;
      const where = key > 0 && key < 10 ? `Notes, Ctrl+${key}` : "Notes";
      if (r) say(r.ai ? `Ton bilan de la semaine dernière est prêt (${where}).` : `Bilan de la semaine dernière créé sans texte IA (${r.reason}).`, r.ai ? "ok" : "info");
      // The first days of a month: last month's review too.
      const mr = await autoMonthIfDue();
      if (mr) {
        await notify({ title: "Ton bilan du mois est prêt", body: mr.ai ? "Argent, heures, objectifs, énergie : dans Notes › Bilans." : "Les chiffres sont dans Notes › Bilans (sans texte IA).", icon: "chart-column", view: "notes" }, app.settings.notifyStyle);
      }
    } catch (e) {
      console.error("auto review", e);
    } finally {
      reviewBusy = false;
    }
  }

  /** `/note` opens Notes; `/note Titre #Catégorie` creates the note and opens it. */
  async function handleNote(args: string): Promise<boolean> {
    const { title, folder } = parseNoteArgs(args);
    if (title) {
      if (folder) await createFolder(folder);
      const note = await createNote(title, folder);
      app.openNoteId = note.id;
    } else if (folder) {
      say("Donne un nom à la note : /note Titre #Catégorie", "error");
      return false;
    }
    app.view = "notes";
    say("");
    return true;
  }

  async function handleCat(args: string): Promise<boolean> {
    const parsed = parseCatArgs(args);
    if ("error" in parsed) { say(parsed.error, "error"); return false; }
    if (app.categories.some((c) => c.slug === parsed.slug)) {
      say(`La catégorie /${parsed.slug} existe déjà.`, "error");
      return false;
    }
    await createCategory(parsed);
    await reloadEntries();
    const fields = parsed.fields.map((f) => f.label).join(", ") || "texte libre en note";
    say(`Catégorie /${parsed.slug} créée (${fields}).`, "ok");
    return true;
  }

  // Once the Claude panel has been shown, keep it mounted (session survives).
  $effect(() => { if (app.view === "claude") app.claude.opened = true; });

  // Ctrl+1…8 follow the visible tabs (Réglages → Onglets).
  const VIEWS = $derived<View[]>(parseTabs(app.settings.tabs));

  /** A palette result: open the right view (and item). */
  function paletteGo(a: PaletteAction) {
    if (a.kind === "view") app.view = a.view as View;
    else if (a.kind === "task") { app.openTaskId = a.id; app.view = "tasks"; }
    else if (a.kind === "project") { app.openProjectId = a.id; app.view = "projects"; }
    else if (a.kind === "note") { app.openNoteId = a.id; app.view = "notes"; }
    else if (a.kind === "agenda") { app.openAgendaDay = a.day; app.view = "agenda"; }
    else if (a.kind === "habits") app.view = "habits";
    else if (a.kind === "open") openItem(a.item);
  }

  function onKeyup(e: KeyboardEvent) {
    if (e.key === "Control") app.showKeys = false;
  }

  function onKeydown(e: KeyboardEvent) {
    // Ctrl held alone: the tabs show their key.
    if (e.key === "Control" && !e.repeat) app.showKeys = true;
    else if (app.showKeys && e.key !== "Control") app.showKeys = false;
    // Ctrl+K: the palette (search, go to, create).
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      app.paletteRequest++;
      return;
    }
    // Inside the terminal, Escape belongs to Claude (it interrupts it).
    // Shift+Escape always closes the overlay.
    const inTerminal = (e.target as HTMLElement | null)?.closest?.(".xterm");
    if (e.key === "Escape" && inTerminal && !e.shiftKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      // First Escape cancels an AI proposal, the next one closes the overlay.
      if (app.pending) cancelPending();
      else if (e.shiftKey || !consumeEscape()) closeOverlay();
    } else if ((e.ctrlKey || e.metaKey) && ["1", "2", "3", "4", "5", "6", "7", "8", "9"].includes(e.key)) {
      e.preventDefault();
      const v = VIEWS[Number(e.key) - 1];
      if (v) app.view = v;
    }
  }

  onMount(() => {
    bar.focus();
    initFocus().catch((e) => console.error("focus", e));
    // Settings first (GitHub username), then a first sync, then every 10 min.
    const settingsReady = reloadSettings().catch((e) => say(`Réglages illisibles : ${e}`, "error"));
    settingsReady.then(runGithubSync);
    const githubTimer = setInterval(runGithubSync, GITHUB_POLL_MS);
    // Agenda notifications, checked every 30 s while LifeOS runs (even hidden).
    // Daily backup (database + notes), checked with the reminders.
    const dailyBackup = () => backupNow("daily").catch((e) => console.error("backup", e));
    const remindTick = () => {
      checkReminders(app.settings.notifyStyle).catch((e) => console.error("reminders", e));
      checkAgendaHabits(app.settings.notifyStyle).catch((e) => console.error("habits", e));
      checkFollowups(app.settings.notifyStyle).catch((e) => console.error("followups", e));
      dailyBackup();
    };
    remindTick();
    const reminderTimer = setInterval(remindTick, REMINDER_INTERVAL_MS);
    reloadNoteFolders().catch(() => {});
    const wallpaper = () => loadWallpaper().catch((e) => console.error("wallpaper", e));
    wallpaper();
    const dataReady = Promise.all([reloadEntries(), reloadTasks(), reloadProjects()]).catch((e) =>
      say(`Base de données indisponible : ${e}`, "error"),
    );
    // Needs settings (provider) and data (categories, streaks).
    Promise.all([settingsReady, dataReady]).then(autoReview);
    // Rust emits this each time the overlay appears.
    const unlisten = onOverlayShown(() => {
      say("");
      wallpaper(); // it may have changed while hidden
      loadBlocks().catch(() => {}); // a screen widget may have changed a block
      reloadTasks(); // the day may have changed while hidden
      autoReview(); // a new week may have started while LifeOS kept running
      if (app.view === "claude") document.querySelector<HTMLElement>(".xterm-helper-textarea")?.focus();
      else if (app.view !== "notes") bar.focus();
    });
    const animations = setupOverlayAnimation();
    const flushers = setupFlushOnHide();
    loadBlocks().catch((e) => console.error("home blocks", e));
    listFinCategories().then((c) => { app.financeCategories = c.map((x) => x.name); }).catch(() => {});
    restoreScreenWidgets().catch((e) => console.error("widgets", e));
    // A screen widget asked to open LifeOS on its view.
    const unView = listen<View>("overlay://view", (e) => (app.view = e.payload));
    const stopGlass = trackGlassPointer();
    return () => {
      animations.then((fs) => fs.forEach((f) => f()));
      flushers.then((fs) => fs.forEach((f) => f()));
      unView.then((f) => f());
      stopGlass();
      unlisten.then((f) => f());
      clearInterval(githubTimer);
      clearInterval(reminderTimer);
    };
  });
</script>

<svelte:window onkeydown={onKeydown} onkeyup={onKeyup} onblur={() => (app.showKeys = false)} />

{#if app.journalOpen}
  <JournalDialog onclose={() => (app.journalOpen = false)} />
{/if}
{#if focus.dialog}
  <FocusDialog onclose={() => (focus.dialog = false)} />
{/if}
{#if app.quickEntry !== undefined}
  <QuickEntry categoryId={app.quickEntry} onclose={() => (app.quickEntry = undefined)} />
{/if}
{#if app.help !== null}
  <HelpDialog {commands} focus={app.help}
    onpick={(text) => { app.help = null; bar.fill(text); }}
    onclose={() => { app.help = null; bar.focus(); }} />
{/if}

<div class="bg" aria-hidden="true">
  {#if scene}<Scene id={scene} />{/if}
</div>
<main>
  <Nav />
  <div class="content">
    {#if app.view !== "claude"}
      <!-- Re-created on each view change: plays the entry animation. -->
      {#key app.view}
        <div class="view anim-rise">
          {#if app.view === "dashboard"}<Dashboard />
          {:else if app.view === "tasks"}<Tasks />
          {:else if app.view === "projects"}<Projects />
          {:else if app.view === "agenda"}<Agenda />
          {:else if app.view === "habits"}<Habits />
          {:else if app.view === "tables"}<Tables />
          {:else if app.view === "finance"}<Finance />
          {:else if app.view === "notes"}<Notes />
          {:else if app.view === "activity"}<Activity />
          {:else if app.view === "settings"}<Settings />{/if}
        </div>
      {/key}
    {/if}
    <!-- Kept mounted once opened, so the claude session survives view changes. -->
    {#if app.claude.opened || app.view === "claude"}
      <div class="panel" class:hidden={app.view !== "claude"}><Claude /></div>
    {/if}
  </div>
  <footer>
    {#if app.pending}
      <EntryPreview entry={app.pending} onconfirm={confirmPending} oncancel={cancelPending} />
    {/if}
    <div class="barwrap">
      <Toast message={app.toast.message} kind={app.toast.kind} action={app.toast.action} onclose={() => say("")} />
      <CommandBar bind:this={bar} onsubmit={handle} {commands} {tokenData} onhelp={() => (app.help = "")} onpick={paletteGo} />
    </div>
    {#if app.view === "dashboard"}
      <CategoryChips categories={app.categories} onpick={(cmd) => bar.fill(cmd)} />
    {/if}
  </footer>
</main>

<style>
  main {
    height: 100%;
    display: flex;
    flex-direction: column;
    position: relative;
    /* Keeps loose text (hints, toolbars) readable on bright wallpapers. */
    text-shadow: var(--loose-shadow);
    padding: 20px 24px 16px;
  }
  /* Fixed page: views fit the window and scroll inside their own panels. */
  /* Wallpaper (or a gradient) under a dark veil, set from Réglages. */
  .bg {
    position: fixed; inset: 0;
    background: var(--wallpaper) center / cover no-repeat, var(--veil);
  }
  /* Transparent mode: no wallpaper, the windows behind LifeOS show through the veil. */
  :global(:root[data-bg="transparent"]) .bg { background: none; }
  /* Ambiance: its scene (drawn inside .bg), under the veil. */
  :global(:root[data-bg="scene"]) .bg { background: var(--veil); }
  .bg::after { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--veil) var(--overlay-tint), transparent); }
  /* The view is one layer: nothing inside it (home blocks, panels) can cover the nav or the footer. */
  .content { flex: 1; overflow: hidden; min-height: 0; display: flex; flex-direction: column; isolation: isolate; }
  main > :global(nav) { z-index: 2; }
  .content > :global(*) { flex: 1; min-height: 0; }
  .view { display: flex; flex-direction: column; }
  .view > :global(*) { flex: 1; min-height: 0; }
  .panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  /* Shown again (display none → flex) replays the entry animation. */
  .panel:not(.hidden) { animation: lifeos-rise 360ms var(--ease) backwards; }
  .panel.hidden { display: none; }
  footer { position: relative; z-index: 3; display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 12px; flex-shrink: 0; }
  .barwrap { position: relative; width: min(760px, 100%); display: flex; justify-content: center; }
  .barwrap > :global(.wrap) { width: 100%; }
</style>
