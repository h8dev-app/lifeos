<script lang="ts">
  import IdeasPanel from "../components/ideas/IdeasPanel.svelte";
  import LinksBox from "../components/links/LinksBox.svelte";
  import GoalsPanel from "../components/goals/GoalsPanel.svelte";
  import { onMount, untrack } from "svelte";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import Icon from "../components/Icon.svelte";
  import Select from "../components/Select.svelte";
  import ProjectDialog from "../components/ProjectDialog.svelte";
  import TaskDialog, { type TaskForm } from "../components/TaskDialog.svelte";
  import EventDialog from "../components/EventDialog.svelte";
  import { app, guard, reloadNoteFolders, reloadProjects, reloadTasks, say } from "../lib/app.svelte";
  import {
    createProject, deleteProject, setProjectStatus, updateProject, addMilestone, setMilestoneDone, deleteMilestone,
    type ProjectInput,
  } from "../lib/db/projects";
  import {
    addTask, deleteTask, ensureTaskCategory, listProjectTasks, setTaskDone, setTasksStatus, updateTask, type Task,
  } from "../lib/db/tasks";
  import { createEvent, listProjectEvents, type EventInput } from "../lib/db/events";
  import { createFolder, createNote, listNotes, type NoteMeta } from "../lib/db/notes";
  import { fetchRepoCommits, type RepoCommit } from "../lib/activity/github";
  import { loadAwDay } from "../lib/activity/activitywatch";
  import { formatSeconds } from "../lib/activity/timeline";
  import { addDays, daysBetween, formatDay, today, toLocalDate } from "../lib/dates";
  import { formatMinutes, minutesOf, type AgendaEvent } from "../lib/agenda/agenda";
  import { priorityOf, STATUSES } from "../lib/tasks/board";
  import { onEscape } from "../lib/overlay";
  import CategoryIcon from "../components/CategoryIcon.svelte";
  import BacklogPage from "../components/BacklogPage.svelte";
  import CourseNotes from "../components/CourseNotes.svelte";
  import QuickEntry from "../components/QuickEntry.svelte";
  import ExamsPage from "../components/ExamsPage.svelte";
  import { listExams, listSections } from "../lib/db/binder";
  import { countdown, sortExams, type BinderSection, type Exam } from "../lib/projects/binder";
  import { listStories } from "../lib/db/stories";
  import { backlogTotals, recommendedOrder, type Story } from "../lib/projects/backlog";
  import { formatHours, schedule } from "../lib/projects/schedule";
  import { setProjectModules } from "../lib/db/projects";
  import { listEntriesBetween, type RecentEntry } from "../lib/db/entries";
  import { formatEntryData } from "../lib/format";
  import {
    goalMetrics, goalPct, goalStart, goalValue, hasModule, MODULE_TYPES, moduleTitle, needsCourseUpgrade, PERIOD_LABELS,
    upgradeToCourses,
    type GoalPeriod, type ModuleType, type ProjectModule,
  } from "../lib/projects/modules";
  import {
    nextMilestone, overdueCount, parseRepo, progressOf, projectTime, PROJECT_STATUSES, sortMilestones, statusLabel,
    type Project, type ProjectStatus,
  } from "../lib/projects/projects";

  let tasks = $state<Task[]>([]);
  let filter = $state<"active" | "done">("active");
  let openId = $state<string | null>(app.openProjectId);
  /** Module page shown inside a project (null = the project's overview). */
  let section = $state<ModuleType | null>(null);
  let stories = $state<Story[]>([]);
  // Course binder and exams (summaries; revision = exam's pages in the binder).
  let binderInfo = $state<{ sections: BinderSection[]; notes: number }>({ sections: [], notes: 0 });
  let projExams = $state<Exam[]>([]);
  let revise = $state<{ ids: string[]; title: string } | null>(null);
  /** Quick habit log: category id (undefined = closed). */
  let quickFor = $state<string | undefined>(undefined);
  let projectDialog = $state<{ project: Project | null } | null>(null);
  let taskDialog = $state<{ task: Task | null; milestoneId: string | null } | null>(null);
  let eventDialog = $state(false);

  // Time spent, last 7 days (ActivityWatch, read once).
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  type Spans = Awaited<ReturnType<typeof loadAwDay>>;
  let aw = $state<Spans | null>(null);

  const open = $derived(app.projects.find((p) => p.id === openId) ?? null);
  const shown = $derived(app.projects.filter((p) => (filter === "done") === (p.status === "done")));
  const tasksOf = (id: string) => tasks.filter((t) => t.projectId === id);
  const milestonesOf = (id: string) => sortMilestones(app.milestones.filter((m) => m.projectId === id));
  const timeOf = (p: Project) =>
    aw?.ok ? projectTime(aw.spans, p.keywords, (ms) => toLocalDate(new Date(ms))) : null;

  // Habit entries for the goals shown on the cards.
  let cardEntries = $state<RecentEntry[]>([]);

  async function reload() {
    tasks = await listProjectTasks();
    const withGoals = app.projects.filter((p) => p.modules.some((m) => m.type === "goals" && m.goals?.length));
    if (withGoals.length) {
      const since = Math.min(...withGoals.map((p) => entriesSince(p).getTime()));
      cardEntries = await listEntriesBetween(new Date(since).toISOString(), new Date().toISOString());
    }
  }

  onMount(() => {
    app.openProjectId = null;
    guard(reload);
    const from = new Date(`${days[0]}T00:00:00`);
    loadAwDay(from, new Date()).then((r) => (aw = r)).catch(() => {});
    // Escape: back from a project to the list, then (App) closes the overlay.
    // Escape: module page → project overview → projects list → (App) closes the overlay.
    return onEscape(() => {
      if (section) { section = null; return true; }
      if (!openId) return false;
      openId = null;
      return true;
    });
  });

  // `/projet <nom>` while this view is already shown.
  $effect(() => {
    if (app.openProjectId) { openId = app.openProjectId; app.openProjectId = null; }
  });

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => {
      await action();
      await Promise.all([reload(), reloadProjects(), reloadTasks()]);
    });
  };

  // ------------------------------------------------------------ project CRUD

  async function saveProject(input: ProjectInput) {
    const editing = projectDialog?.project;
    projectDialog = null;
    await run(async () => {
      if (editing) {
        await updateProject(editing.id, input);
        await loadDetail({ ...editing, ...input });
      } else {
        const notesFolder = await createFolder(input.name).catch(() => null);
        const p = await createProject({ ...input, notesFolder });
        await reloadNoteFolders();
        openId = p.id;
        say(`Projet « ${p.name} » créé. Ajoute des tâches ici ou avec /tache … +${p.slug}`, "ok");
      }
    });
  }

  async function removeProject() {
    const p = projectDialog?.project;
    projectDialog = null;
    if (!p) return;
    openId = null;
    await run(() => deleteProject(p.id));
    say(`Projet « ${p.name} » supprimé (ses tâches et rendez-vous restent, sans projet).`);
  }

  // ------------------------------------------------------------ detail data

  let notes = $state<NoteMeta[]>([]);
  let events = $state<AgendaEvent[]>([]);
  let commits = $state<RepoCommit[] | { error: string } | null>(null);
  let newMilestone = $state("");
  let newMilestoneDate = $state("");
  let newNote = $state("");
  let repoInput = $state("");
  let editingRepo = $state(false);
  const repoParsed = $derived(parseRepo(repoInput));

  /** Link (or change) the GitHub repository from the project page. */
  async function linkRepo(e: SubmitEvent) {
    e.preventDefault();
    if (!open || !repoParsed) return;
    const p = { ...open, repo: repoParsed };
    repoInput = "";
    editingRepo = false;
    await run(() => updateProject(p.id, p));
    await guard(() => loadDetail(p));
    say(`Dépôt ${p.repo} lié au projet.`, "ok");
  }

  // Habit entries for goals and followed habits (since the project start, or this month / week if later).
  let projEntries = $state<RecentEntry[]>([]);
  function entriesSince(p: Project): Date {
    const now = new Date();
    const starts = [new Date(p.createdAt), goalStart("month", now, now), goalStart("week", now, now)];
    return new Date(Math.min(...starts.map((d) => d.getTime())));
  }

  /** Bumped on each load: answers of a project left meanwhile are dropped. */
  let loadSeq = 0;

  async function loadDetail(p: Project) {
    const my = ++loadSeq;
    const backlog = hasModule(p.modules, "backlog");
    const exams = hasModule(p.modules, "exams");
    const binder = hasModule(p.modules, "binder");
    const habits = hasModule(p.modules, "goals") || hasModule(p.modules, "habits");
    const [st, ex, secs, entries, allNotes, evs] = await Promise.all([
      backlog ? listStories(p.id) : Promise.resolve([]),
      exams ? listExams(p.id) : Promise.resolve([]),
      binder ? listSections(p.id) : Promise.resolve(null),
      habits ? listEntriesBetween(entriesSince(p).toISOString(), new Date().toISOString()) : Promise.resolve(null),
      listNotes(),
      listProjectEvents(p.id, today()),
    ]);
    if (my !== loadSeq) return;
    stories = st;
    projExams = ex;
    if (secs) binderInfo = { sections: secs, notes: p.notesFolder ? allNotes.filter((n) => n.folder === p.notesFolder).length : 0 };
    if (entries) projEntries = entries;
    notes = p.notesFolder ? allNotes.filter((n) => n.folder === p.notesFolder) : [];
    events = evs;
    commits = null;
    if (p.repo && hasModule(p.modules, "github")) {
      fetchRepoCommits(p.repo)
        .then((c) => { if (my === loadSeq) commits = c; })
        .catch((e) => { if (my === loadSeq) commits = { error: String(e.message ?? e) }; });
    }
  }

  // ------------------------------------------------------------ modules

  /** Change one module's settings (goals, links, followed habits) and save. */
  async function updateModule(p: Project, type: ModuleType, patch: Partial<ProjectModule>) {
    const modules = p.modules.map((m) => (m.type === type ? { ...m, ...patch } : m));
    await run(() => setProjectModules(p.id, modules));
  }

  /** Replace every module at once (course upgrade). */
  async function updateAllModules(p: Project, modules: ProjectModule[]) {
    await run(() => setProjectModules(p.id, modules));
    await guard(() => loadDetail({ ...p, modules }));
    say("Notes de cours par catégorie et examens ajoutés au projet.", "ok");
  }

  // A habit was logged (here or from the bar): goals and habits update.
  $effect(() => {
    void app.recent;
    untrack(() => {
      if (open && (hasModule(open.modules, "goals") || hasModule(open.modules, "habits"))) {
        const p = open;
        guard(async () => { projEntries = await listEntriesBetween(entriesSince(p).toISOString(), new Date().toISOString()); });
      }
      guard(reload);
    });
  });

  // Leaving the binder ends the revision of an exam.
  $effect(() => { if (section !== "binder") untrack(() => (revise = null)); });

  const fmtNum = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

  let goalLabel = $state("");
  let goalCat = $state("");
  let goalField = $state("count");
  let goalTarget = $state<number | string>("");
  let goalPeriod = $state<GoalPeriod>("total");
  $effect(() => { if (!goalCat && app.categories[0]) goalCat = app.categories[0].id; });
  const goalCatMetrics = $derived.by(() => {
    const c = app.categories.find((x) => x.id === goalCat);
    return c ? goalMetrics(c) : [];
  });
  // The measure must exist for the chosen habit.
  $effect(() => { if (!goalCatMetrics.some((x) => x.field === goalField)) goalField = "count"; });

  async function addGoal(e: SubmitEvent, p: Project) {
    e.preventDefault();
    const target = Number(goalTarget);
    if (!goalLabel.trim() || !(target > 0) || !goalCat) return;
    const m = p.modules.find((x) => x.type === "goals");
    const goal = { id: crypto.randomUUID(), label: goalLabel.trim(), categoryId: goalCat, field: goalField, target, period: goalPeriod };
    goalLabel = "";
    goalTarget = "";
    await updateModule(p, "goals", { goals: [...(m?.goals ?? []), goal] });
    if (projEntries.length === 0) projEntries = await listEntriesBetween(entriesSince(p).toISOString(), new Date().toISOString());
  }

  async function removeGoal(p: Project, id: string) {
    const m = p.modules.find((x) => x.type === "goals");
    await updateModule(p, "goals", { goals: (m?.goals ?? []).filter((g) => g.id !== id) });
  }

  let linkLabel = $state("");
  let linkUrl = $state("");
  async function addLink(e: SubmitEvent, p: Project, m: ProjectModule) {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!/^https?:\/\/\S+/i.test(url)) return;
    const label = linkLabel.trim() || url.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60);
    linkLabel = "";
    linkUrl = "";
    await updateModule(p, "links", { links: [...(m.links ?? []), { label, url }] });
  }

  let editingFolder = $state(false);
  let folderInput = $state("");
  async function saveFolder(e: SubmitEvent, p: Project) {
    e.preventDefault();
    const folder = folderInput.trim();
    if (!folder) return;
    editingFolder = false;
    folderInput = "";
    await run(() => updateProject(p.id, { ...p, folder }));
  }

  // Load the detail when another project opens (not on every data reload).
  $effect(() => {
    const id = openId;
    untrack(() => (section = null));
    if (!id) return;
    untrack(() => {
      const p = app.projects.find((x) => x.id === id);
      if (p) guard(() => loadDetail(p));
    });
  });

  const detailTasks = $derived(open ? tasksOf(open.id) : []);
  const detailMilestones = $derived(open ? milestonesOf(open.id) : []);
  const dueTasks = $derived(
    detailTasks.filter((t) => t.status !== "done" && t.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 6),
  );
  const openTime = $derived(open ? timeOf(open) : null);
  const maxDay = $derived(openTime ? Math.max(1, ...days.map((d) => openTime.byDay[d] ?? 0)) : 1);

  async function addMs(e: SubmitEvent) {
    e.preventDefault();
    if (!open || !newMilestone.trim()) return;
    const [title, due] = [newMilestone, newMilestoneDate || null];
    newMilestone = "";
    newMilestoneDate = "";
    await run(() => addMilestone(open.id, title, due));
  }

  async function addNote(e: SubmitEvent) {
    e.preventDefault();
    if (!open || !newNote.trim()) return;
    const p = open;
    const title = newNote.trim();
    newNote = "";
    await guard(async () => {
      let folder = p.notesFolder;
      if (!folder) {
        folder = await createFolder(p.name);
        await updateProject(p.id, { ...p, notesFolder: folder });
        await reloadProjects();
      }
      const note = await createNote(title, folder);
      await reloadNoteFolders();
      app.openNoteId = note.id;
      app.view = "notes";
    });
  }

  function openNote(id: string) {
    app.openNoteId = id;
    app.view = "notes";
  }

  function openKanban(p: Project) {
    app.taskProjectFilter = p.id;
    app.view = "tasks";
  }

  function openClaude(p: Project) {
    if (!p.folder) return;
    app.claude.request = p.folder;
    app.view = "claude";
  }

  async function saveTask(f: TaskForm) {
    const t = taskDialog?.task;
    taskDialog = null;
    await run(async () => {
      const categoryId = f.newCategory ? await ensureTaskCategory(f.newCategory) : f.categoryId;
      if (t) {
        await updateTask(t.id, {
          title: f.title, dueDate: f.dueDate, categoryId, priority: f.priority, projectId: f.projectId, milestoneId: f.milestoneId,
        });
        if (f.status !== t.status) await setTasksStatus([t.id], f.status);
      } else {
        await addTask({
          title: f.title, dueDate: f.dueDate, categoryId, priority: f.priority, status: f.status,
          projectId: f.projectId, milestoneId: f.milestoneId,
        });
      }
    });
  }

  async function saveEvent(e: EventInput) {
    eventDialog = false;
    await guard(async () => {
      await createEvent(e);
      app.agendaVersion++;
      if (open) events = await listProjectEvents(open.id, today());
      say("Rendez-vous ajouté.", "ok");
    });
  }

  const eventWhen = (e: AgendaEvent) => `${formatDay(e.day)}${e.startAt ? ` · ${formatMinutes(minutesOf(e.startAt))}` : ""}`;
  const DAY_LETTERS = ["D", "L", "M", "M", "J", "V", "S"];
</script>

{#if !open}
  <!-- ------------------------------------------------------------ list -->
  <section class="list">
    <div class="toolbar glass">
      <span class="ui-seg" role="tablist" aria-label="Projets ou objectifs">
        <button role="tab" aria-selected={app.projectsTab === "projects"} onclick={() => (app.projectsTab = "projects")}><Icon name="briefcase" size={14} /> Projets</button>
        <button role="tab" aria-selected={app.projectsTab === "goals"} onclick={() => (app.projectsTab = "goals")}><Icon name="goal" size={14} /> Objectifs</button>
        <button role="tab" aria-selected={app.projectsTab === "ideas"} onclick={() => (app.projectsTab = "ideas")}><Icon name="sparkles" size={14} /> Idées</button>
      </span>
      {#if app.projectsTab === "projects"}
        <span class="ui-seg" role="group" aria-label="Filtre">
          <button aria-pressed={filter === "active"} onclick={() => (filter = "active")}>En cours <span class="n">{app.projects.filter((p) => p.status !== "done").length}</span></button>
          <button aria-pressed={filter === "done"} onclick={() => (filter = "done")}>Finis <span class="n">{app.projects.filter((p) => p.status === "done").length}</span></button>
        </span>
        <span class="grow"></span>
        <button class="ui-btn primary" onclick={() => (projectDialog = { project: null })}><Icon name="plus" size={15} /> Nouveau projet</button>
      {/if}
    </div>

    {#if app.projectsTab === "goals"}
      <GoalsPanel />
    {:else if app.projectsTab === "ideas"}
      <IdeasPanel />
    {:else if shown.length === 0}
      <div class="empty glass">
        <Icon name="briefcase" size={28} />
        <p>{filter === "done" ? "Aucun projet fini pour l'instant." : "Aucun projet. Crée-en un, ou tape /projet LifeOS."}</p>
        {#if filter === "active"}
          <button class="ui-btn primary" onclick={() => (projectDialog = { project: null })}><Icon name="plus" size={15} /> Nouveau projet</button>
        {/if}
      </div>
    {:else}
      <div class="cards">
        {#each shown as p, i (p.id)}
          {@const pt = tasksOf(p.id)}
          {@const prog = progressOf(pt)}
          {@const late = overdueCount(pt, today())}
          {@const next = nextMilestone(milestonesOf(p.id))}
          {@const time = hasModule(p.modules, "time") ? timeOf(p) : null}
          {@const withTasks = hasModule(p.modules, "tasks")}
          {@const goal = p.modules.find((m) => m.type === "goals")?.goals?.[0]}
          {@const gpct = goal ? goalPct(goalValue(goal, cardEntries, goalStart(goal.period, new Date(), new Date(p.createdAt))), goal.target) : 0}
          <button class="card glass anim-rise" style:animation-delay="{i * 40}ms" onclick={() => (openId = p.id)}>
            <span class="head">
              <span class="pic" style:background={p.color}>{#if p.icon}<Icon name={p.icon} size={16} />{/if}</span>
              <span class="pname">{p.name}</span>
              {#if p.dueDate && p.status !== "done"}
                {@const left = daysBetween(today(), p.dueDate)}
                <span class="ui-badge" class:warn={left >= 0 && left <= 14} class:danger={left < 0} title="Échéance {formatDay(p.dueDate)}">{left < 0 ? `${-left} j de retard` : left === 0 ? "aujourd'hui" : `J-${left}`}</span>
              {:else}
                <span class="ui-badge" class:ok={p.status === "done"}>{statusLabel(p.status)}</span>
              {/if}
            </span>
            {#if p.description}<span class="desc">{p.description}</span>{/if}
            {#if withTasks || goal}
              <span class="bar"><span style:width="{withTasks ? prog.pct : gpct}%" style:background={p.color}></span></span>
            {/if}
            <span class="meta">
              {#if withTasks}<span>{prog.done}/{prog.total} tâches · {prog.pct} %</span>{/if}
              {#if goal}<span><Icon name="target" size={12} /> {goal.label} · {gpct} %</span>{/if}
              {#if late}<span class="late"><Icon name="alarm-clock" size={12} /> {late} en retard</span>{/if}
              {#if time && time.total > 0}<span><Icon name="activity" size={12} /> {formatSeconds(time.total)} / 7 j</span>{/if}
            </span>
            {#if next || p.dueDate}
              <span class="meta">
                {#if next}<span><Icon name="flag" size={12} /> {next.title}{next.dueDate ? ` · ${formatDay(next.dueDate)}` : ""}</span>{/if}
                {#if p.dueDate}<span><Icon name="calendar" size={12} /> {formatDay(p.dueDate)}</span>{/if}
              </span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </section>
{:else}
  <!-- ------------------------------------------------------------ detail -->
  {@const current = section ? open.modules.find((m) => m.type === section) : undefined}
  <section class="detail">
    <div class="toolbar glass">
      <button class="ui-btn icon" onclick={() => (current ? (section = null) : (openId = null))}
        title={current ? `Retour à ${open.name} (Échap)` : "Retour aux projets (Échap)"} aria-label="Retour"><Icon name="chevron-left" size={16} /></button>
      <span class="pic big" style:background={open.color}>{#if open.icon}<Icon name={open.icon} size={18} />{/if}</span>
      <div class="titles">
        {#if current}
          <button class="crumb" onclick={() => (section = null)}>{open.name}</button>
          <h2>{moduleTitle(current)}</h2>
        {:else}
          <h2>{open.name}</h2>
          <span class="sub">+{open.slug}{open.dueDate ? ` · échéance ${formatDay(open.dueDate)}` : ""}</span>
        {/if}
      </div>
      {#if !current}
        <Select label="Statut" value={open.status} onchange={(v) => run(() => setProjectStatus(open.id, v as ProjectStatus))}
          options={PROJECT_STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
      {/if}
      <span class="grow"></span>
      {#if !current}
        <button class="ui-btn" onclick={() => (projectDialog = { project: open })} title="Nom, modules, couleur…"><Icon name="settings" size={15} /> Modifier</button>
      {/if}
    </div>

    {#if current}
      <div class="page">{@render module(open, current)}</div>
    {:else if open.modules.length === 0}
      <div class="empty glass">
        <Icon name="sparkles" size={26} />
        <p>Ce projet n'a encore aucun module. Choisis ce qu'il contient : backlog, tâches, objectifs, habitudes, agenda, notes, liens…</p>
        <button class="ui-btn primary" onclick={() => (projectDialog = { project: open })}><Icon name="plus" size={15} /> Ajouter des modules</button>
      </div>
    {:else}
      {#if open.description}<p class="pdesc">{open.description}</p>{/if}
      <div class="plinks glass"><LinksBox self={{ kind: "project", id: open.id }} hide={["task"]} /></div>
      {#if needsCourseUpgrade(open.modules)}
        <div class="upgrade">
          <Icon name="book-open" size={16} />
          <span><strong>Nouveau :</strong> classe tes notes de cours par matière et lie-les à tes examens. Tes notes restent les mêmes.</span>
          <button onclick={() => updateAllModules(open, upgradeToCourses(open.modules))}>Activer</button>
        </div>
      {/if}
      <div class="overview">
        {#each open.modules as m, i (m.type)}{@render summary(open, m, i)}{/each}
      </div>
    {/if}
  </section>
{/if}

<!-- One card per module on the project page: the essentials and a link to its page. -->
{#snippet summary(p: Project, m: ProjectModule, i: number)}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="sum glass anim-rise" style:animation-delay="{i * 35}ms" role="button" tabindex="0"
    onclick={() => (section = m.type)} onkeydown={(e) => e.key === "Enter" && (section = m.type)}>
    <div class="sum-head"><Icon name={MODULE_TYPES[m.type].icon} size={15} /><span>{moduleTitle(m)}</span></div>
    <div class="sum-body">
      {#if m.type === "binder"}
        <p class="big">{binderInfo.notes} <small>note{binderInfo.notes > 1 ? "s" : ""} de cours</small></p>
        <p class="muted ellipsis">{binderInfo.sections.length ? binderInfo.sections.map((s) => s.name).join(" · ") : "Aucune matière"}</p>
        <div class="mini-tabs">{#each binderInfo.sections.slice(0, 8) as s (s.id)}<span style:background={s.color}></span>{/each}</div>
      {:else if m.type === "exams"}
        {@const nextExam = sortExams(projExams, today()).upcoming[0]}
        <p class="big-text">{nextExam ? nextExam.title : "Aucun examen à venir"}</p>
        <p class="muted">{nextExam ? `${formatDay(nextExam.day)} · ${countdown(nextExam.day, today())}` : `${projExams.length} au total`}</p>
      {:else if m.type === "backlog"}
        {@const bt = backlogTotals(stories)}
        {@const plan = schedule(recommendedOrder(stories).order, { start: today(), maxPerDay: m.hoursPerDay ?? 4, weekends: m.weekends === true })}
        <p class="big">{bt.open} <small>stor{bt.open > 1 ? "ies" : "y"} à faire</small></p>
        <p class="muted">{formatHours(bt.hoursLeft)} de travail{plan.endDay && bt.open ? ` · fin ${formatDay(plan.endDay)}` : ""}</p>
        {#if bt.open + bt.done}<span class="bar"><span style:width="{(bt.done / (bt.open + bt.done)) * 100}%" style:background={p.color}></span></span>{/if}
      {:else if m.type === "tasks"}
        {@const pr = progressOf(detailTasks)}
        {@const late = overdueCount(detailTasks, today())}
        <p class="big">{pr.total - pr.done} <small>à faire</small></p>
        <p class="muted">{pr.done} faite{pr.done > 1 ? "s" : ""}{late ? ` · ${late} en retard` : ""}</p>
        {#if pr.total}<span class="bar"><span style:width="{pr.pct}%" style:background={p.color}></span></span>{/if}
      {:else if m.type === "milestones"}
        {@const next = nextMilestone(detailMilestones)}
        {@const reached = detailMilestones.filter((x) => x.doneAt).length}
        <p class="big-text">{next ? next.title : detailMilestones.length ? "Tout est atteint" : "Aucune étape"}</p>
        <p class="muted">{next?.dueDate ? `${formatDay(next.dueDate)} · ` : ""}{reached}/{detailMilestones.length} atteinte{reached > 1 ? "s" : ""}</p>
      {:else if m.type === "goals"}
        {#each (m.goals ?? []).slice(0, 2) as g (g.id)}
          {@const pct = goalPct(goalValue(g, projEntries, goalStart(g.period, new Date(), new Date(p.createdAt))), g.target)}
          <p class="goal-line"><span>{g.label}</span><span class="muted">{pct} %</span></p>
          <span class="bar"><span style:width="{pct}%" style:background={pct >= 100 ? "var(--ok)" : p.color}></span></span>
        {:else}<p class="muted">Aucun objectif chiffré.</p>{/each}
        {#if m.goals?.[0]}
          <button class="link log" onclick={(e) => { e.stopPropagation(); quickFor = m.goals![0].categoryId; }}><Icon name="check" size={12} /> Noter une séance</button>
        {/if}
      {:else if m.type === "habits"}
        {#each (m.categoryIds ?? []).slice(0, 3) as cid (cid)}
          {@const cat = app.categories.find((c) => c.id === cid)}
          {#if cat}<p class="goal-line"><span>{cat.name}</span><span class="muted">{app.streaks.find((s) => s.categoryId === cid)?.current ?? 0} j d'affilée</span></p>{/if}
        {:else}<p class="muted">Aucune habitude suivie.</p>{/each}
        {#if m.categoryIds?.[0]}
          <button class="link log" onclick={(e) => { e.stopPropagation(); quickFor = m.categoryIds![0]; }}><Icon name="check" size={12} /> Noter</button>
        {/if}
      {:else if m.type === "agenda"}
        {@const next = events[0]}
        <p class="big-text">{next ? next.title : "Rien de prévu"}</p>
        <p class="muted">{next ? eventWhen(next) : `/rdv … +${p.slug}`}{dueTasks.length ? ` · ${dueTasks.length} échéance${dueTasks.length > 1 ? "s" : ""}` : ""}</p>
      {:else if m.type === "notes"}
        <p class="big">{notes.length} <small>note{notes.length > 1 ? "s" : ""}</small></p>
        <p class="muted ellipsis">{notes[0] ? `Dernière : ${notes[0].title}` : "Aucune note."}</p>
      {:else if m.type === "time"}
        <p class="big">{openTime ? formatSeconds(openTime.total) : "–"} <small>sur 7 jours</small></p>
        {#if openTime}
          <div class="mini-days">
            {#each days as d (d)}<span><span style:height="{((openTime.byDay[d] ?? 0) / maxDay) * 100}%" style:background={p.color}></span></span>{/each}
          </div>
        {:else}<p class="muted">{p.keywords.length ? "ActivityWatch indisponible." : "Ajoute des mots-clés."}</p>{/if}
      {:else if m.type === "github"}
        {#if !p.repo}
          <p class="muted">Aucun dépôt lié.</p>
        {:else if commits && !("error" in commits) && commits[0]}
          <p class="big-text ellipsis">{commits[0].message}</p>
          <p class="muted">{p.repo} · {commits[0].date ? formatDay(commits[0].date.slice(0, 10)) : ""}</p>
        {:else}
          <p class="muted">{p.repo}</p>
        {/if}
      {:else if m.type === "links"}
        {#each (m.links ?? []).slice(0, 3) as l (l.url)}
          <button class="link" onclick={(e) => { e.stopPropagation(); openUrl(l.url); }} title={l.url}><Icon name="external-link" size={12} /> {l.label}</button>
        {:else}<p class="muted">Aucun lien.</p>{/each}
      {:else if m.type === "claude"}
        {#if p.folder}
          <p class="muted ellipsis"><code>{p.folder}</code></p>
          <button class="link" onclick={(e) => { e.stopPropagation(); openClaude(p); }}><Icon name="square-terminal" size={12} /> Ouvrir Claude ici</button>
        {:else}<p class="muted">Aucun dossier lié.</p>{/if}
      {/if}
    </div>
    <span class="open">Ouvrir <Icon name="chevron-right" size={13} /></span>
  </div>
{/snippet}

{#snippet module(p: Project, m: ProjectModule)}
  <div class="panel glass" class:grow-panel={m.type === "tasks" || m.type === "backlog"}>
    <div class="ph" class:bare={m.type === "backlog" || m.type === "binder" || m.type === "exams"}>
      <!-- The page's title is already in the toolbar. -->
      <span class="grow"></span>
      {#if m.type === "tasks"}
        <button class="small-btn" onclick={() => (taskDialog = { task: null, milestoneId: null })}><Icon name="plus" size={13} /> Ajouter</button>
      {:else if m.type === "agenda"}
        <button class="small-btn" onclick={() => (eventDialog = true)}><Icon name="plus" size={13} /> Rendez-vous</button>
      {:else if m.type === "time" && openTime}
        <span class="accent">{formatSeconds(openTime.total)} <span class="muted small">/ 7 j</span></span>
      {:else if m.type === "notes" && p.notesFolder}
        <span class="muted small">dossier « {p.notesFolder} »</span>
      {:else if m.type === "github" && p.repo && !editingRepo}
        <span class="repo">
          <button class="tt muted small" onclick={() => openUrl(`https://github.com/${p.repo}`)} title="Ouvrir sur GitHub">{p.repo}</button>
          <button class="icon-btn" onclick={() => { editingRepo = true; repoInput = p.repo ?? ""; }} title="Changer de dépôt" aria-label="Changer de dépôt">
            <Icon name="settings" size={13} />
          </button>
        </span>
      {/if}
    </div>

    {#if m.type === "binder"}
      <CourseNotes project={p} revise={revise?.ids ?? null} reviseTitle={revise?.title ?? ""}
        onclearrevise={() => (revise = null)} onchange={() => guard(() => loadDetail(p))} />

    {:else if m.type === "exams"}
      <ExamsPage project={p} onchange={() => guard(() => loadDetail(p))}
        onrevise={(e) => { revise = { ids: e.noteIds, title: e.title }; section = "binder"; }} />

    {:else if m.type === "backlog"}
      <BacklogPage project={p} module={m} onmodule={(patch) => updateModule(p, "backlog", patch)}
        onchange={() => guard(async () => { await reload(); stories = await listStories(p.id); })} />

    {:else if m.type === "tasks"}
      {#if detailTasks.length === 0}<p class="muted small">Rien pour l'instant. Ou depuis la barre : <code>/tache … +{p.slug}</code></p>{/if}
      {#each STATUSES as s (s.id)}
        {@const list = detailTasks.filter((t) => t.status === s.id)}
        {#if list.length}
          <p class="group">{s.label} <span class="muted">{list.length}</span></p>
          <ul class="tasks">
            {#each list as t (t.id)}
              {@const ms = app.milestones.find((x) => x.id === t.milestoneId)}
              <li class:done={t.status === "done"}>
                <input type="checkbox" checked={t.status === "done"} onchange={(e) => run(() => setTaskDone(t.id, e.currentTarget.checked))} aria-label="Faite" />
                <span class="pdot" style:background={priorityOf(t.priority).color}></span>
                <button class="tt" onclick={() => (taskDialog = { task: t, milestoneId: null })}>{t.title}</button>
                {#if ms}<span class="tag">{ms.title}</span>{/if}
                {#if t.dueDate}<span class="when" class:late={t.status !== "done" && t.dueDate < today()}>{formatDay(t.dueDate)}</span>{/if}
              </li>
            {/each}
          </ul>
        {/if}
      {/each}

    {:else if m.type === "milestones"}
      {#if detailMilestones.length === 0}<p class="muted small">Découpe le projet en étapes datées.</p>{/if}
      <ul class="ms">
        {#each detailMilestones as ms (ms.id)}
          {@const mp = progressOf(detailTasks.filter((t) => t.milestoneId === ms.id))}
          <li class:done={!!ms.doneAt}>
            <input type="checkbox" checked={!!ms.doneAt} onchange={(e) => run(() => setMilestoneDone(ms.id, e.currentTarget.checked))} aria-label="Étape atteinte" />
            <span class="mt">{ms.title}</span>
            {#if mp.total}<span class="mini-bar"><span style:width="{mp.pct}%" style:background={p.color}></span></span>{/if}
            {#if ms.dueDate}<span class="when" class:late={!ms.doneAt && ms.dueDate < today()}>{formatDay(ms.dueDate)}</span>{/if}
            {#if hasModule(p.modules, "tasks")}
              <button class="icon-btn add" onclick={() => (taskDialog = { task: null, milestoneId: ms.id })} title="Tâche dans cette étape" aria-label="Ajouter une tâche à l'étape">
                <Icon name="plus" size={13} />
              </button>
            {/if}
            <button class="icon-btn del" onclick={() => run(() => deleteMilestone(ms.id))} title="Supprimer" aria-label="Supprimer l'étape">
              <Icon name="x" size={13} />
            </button>
          </li>
        {/each}
      </ul>
      <form class="inline" onsubmit={addMs}>
        <input bind:value={newMilestone} placeholder="Nouvelle étape…" aria-label="Nouvelle étape" />
        <input type="date" bind:value={newMilestoneDate} aria-label="Date de l'étape" />
        <button type="submit" disabled={!newMilestone.trim()}><Icon name="plus" size={14} /></button>
      </form>

    {:else if m.type === "goals"}
      {#if !(m.goals ?? []).length}<p class="muted small">Un objectif chiffré se remplit tout seul avec tes saisies (ex. 100 km avec /sport).</p>{/if}
      <ul class="goals">
        {#each m.goals ?? [] as g (g.id)}
          {@const cat = app.categories.find((c) => c.id === g.categoryId)}
          {@const unit = cat ? (goalMetrics(cat).find((x) => x.field === g.field)?.unit ?? "") : ""}
          {@const value = goalValue(g, projEntries, goalStart(g.period, new Date(), new Date(p.createdAt)))}
          {@const pct = goalPct(value, g.target)}
          <li>
            <div class="gline">
              <span class="gname">{#if pct >= 100}<Icon name="trophy" size={14} />{/if} {g.label}</span>
              <span class="gval"><strong>{fmtNum(value)}</strong> / {fmtNum(g.target)} {unit}</span>
              <button class="small-btn" onclick={() => (quickFor = g.categoryId)} title="Noter une séance ({cat?.name ?? ''})"><Icon name="check" size={13} /> Noter</button>
              <button class="icon-btn del" onclick={() => removeGoal(p, g.id)} title="Supprimer l'objectif" aria-label="Supprimer l'objectif"><Icon name="x" size={13} /></button>
            </div>
            <span class="bar"><span style:width="{pct}%" style:background={pct >= 100 ? "var(--ok)" : p.color}></span></span>
            <span class="muted small">{cat?.name ?? "habitude supprimée"} · {PERIOD_LABELS[g.period]} · {pct} %</span>
          </li>
        {/each}
      </ul>
      {#if app.categories.length}
        <form class="goal-form" onsubmit={(e) => addGoal(e, p)}>
          <input bind:value={goalLabel} placeholder="Objectif (ex. Courir 100 km)" aria-label="Nom de l'objectif" />
          <div class="gf-row">
            <Select label="Habitude" bind:value={goalCat} options={app.categories.map((c) => ({ value: c.id, label: c.name, color: c.color ?? undefined }))} />
            <Select label="Mesure" bind:value={goalField} options={goalCatMetrics.map((x) => ({ value: x.field, label: x.label }))} />
          </div>
          <div class="gf-row">
            <input type="number" min="0" step="any" bind:value={goalTarget} placeholder="Cible" aria-label="Cible" />
            <span class="muted small">{goalCatMetrics.find((x) => x.field === goalField)?.unit ?? ""}</span>
            <Select label="Période" bind:value={goalPeriod} options={[
              { value: "total", label: "Depuis le début" }, { value: "week", label: "Par semaine" }, { value: "month", label: "Par mois" },
            ]} />
            <button type="submit" disabled={!goalLabel.trim() || !(Number(goalTarget) > 0) || !goalCat}><Icon name="plus" size={14} /></button>
          </div>
        </form>
      {:else}
        <p class="muted small">Crée d'abord une habitude (ex. /cat sport) pour la suivre ici.</p>
      {/if}

    {:else if m.type === "habits"}
      {@const weekStart = goalStart("week", new Date(), new Date(p.createdAt))}
      {#if !(m.categoryIds ?? []).length}<p class="muted small">Choisis les habitudes liées à ce projet.</p>{/if}
      <ul class="habits">
        {#each m.categoryIds ?? [] as cid (cid)}
          {@const cat = app.categories.find((c) => c.id === cid)}
          {#if cat}
            {@const streak = app.streaks.find((s) => s.categoryId === cid)}
            {@const mine = projEntries.filter((e) => e.categoryId === cid)}
            {@const week = mine.filter((e) => Date.parse(e.occurredAt) >= weekStart.getTime()).length}
            {@const last = mine[mine.length - 1]}
            <li>
              <CategoryIcon icon={cat.icon} color={cat.color} />
              <span class="hname">{cat.name}</span>
              <span class="muted small">{week} cette semaine{streak ? ` · ${streak.current} j d'affilée` : ""}</span>
              {#if last}<span class="hlast">{formatEntryData(cat, last.data)}</span>{/if}
              <button class="small-btn" onclick={() => (quickFor = cid)} title="Noter {cat.name} aujourd'hui"><Icon name="check" size={13} /> Noter</button>
              <button class="icon-btn del" onclick={() => updateModule(p, "habits", { categoryIds: (m.categoryIds ?? []).filter((x) => x !== cid) })}
                title="Ne plus suivre" aria-label="Ne plus suivre {cat.name}"><Icon name="x" size={13} /></button>
            </li>
          {/if}
        {/each}
      </ul>
      {@const others = app.categories.filter((c) => !(m.categoryIds ?? []).includes(c.id))}
      {#if others.length}
        <div class="inline">
          <Select label="Suivre une habitude" mode="action" placeholder="+ Suivre une habitude…"
            onchange={(v) => updateModule(p, "habits", { categoryIds: [...(m.categoryIds ?? []), v] })}
            options={others.map((c) => ({ value: c.id, label: c.name, color: c.color ?? undefined }))} />
        </div>
      {/if}

    {:else if m.type === "agenda"}
      {#if events.length === 0 && dueTasks.length === 0}<p class="muted small">Rien de prévu. <code>/rdv … +{p.slug}</code></p>{/if}
      <ul class="agenda">
        {#each events as e (e.id)}
          <li><Icon name={e.kind === "memo" ? "pin" : "calendar"} size={13} /><span class="tt-s">{e.title}</span><span class="when">{eventWhen(e)}</span></li>
        {/each}
        {#each dueTasks as t (t.id)}
          <li><Icon name="alarm-clock" size={13} /><span class="tt-s">{t.title}</span>
            <span class="when" class:late={t.dueDate! < today()}>{formatDay(t.dueDate!)}</span></li>
        {/each}
      </ul>

    {:else if m.type === "notes"}
      <ul class="notes">
        {#each notes as n (n.id)}
          <li><button class="tt" onclick={() => openNote(n.id)}><Icon name="file-text" size={13} /> {n.title}</button></li>
        {/each}
      </ul>
      <form class="inline" onsubmit={addNote}>
        <input bind:value={newNote} placeholder="Nouvelle note (titre)…" aria-label="Nouvelle note" />
        <button type="submit" disabled={!newNote.trim()}><Icon name="plus" size={14} /></button>
      </form>

    {:else if m.type === "time"}
      {#if aw === null}
        <p class="muted small">Chargement…</p>
      {:else if !aw.ok}
        <p class="muted small">ActivityWatch indisponible.</p>
      {:else if p.keywords.length === 0}
        <p class="muted small">Ajoute des mots-clés (Modifier) pour compter le temps passé.</p>
      {:else}
        <div class="days">
          {#each days as d (d)}
            {@const sec = openTime?.byDay[d] ?? 0}
            <div class="day" title="{formatDay(d)} : {formatSeconds(sec)}">
              <span class="dbar"><span style:height="{(sec / maxDay) * 100}%" style:background={p.color}></span></span>
              <span class="dl">{DAY_LETTERS[new Date(`${d}T12:00:00`).getDay()]}</span>
            </div>
          {/each}
        </div>
        <p class="muted small">Mots-clés : {p.keywords.join(", ")}</p>
      {/if}

    {:else if m.type === "github"}
      {#if !p.repo || editingRepo}
        <form class="inline" onsubmit={linkRepo}>
          <!-- svelte-ignore a11y_autofocus -->
          <input bind:value={repoInput} placeholder="owner/nom ou lien github.com" aria-label="Dépôt GitHub" spellcheck="false" autofocus={editingRepo} />
          <button type="submit" disabled={!repoParsed}>Lier</button>
          {#if editingRepo}<button type="button" onclick={() => (editingRepo = false)}>Annuler</button>{/if}
        </form>
        {#if repoInput.trim() && !repoParsed}<p class="err small">Format : owner/nom, ou le lien de la page GitHub du dépôt.</p>{/if}
        {#if !p.repo}<p class="muted small">Ex. h8dev-app/lifeos. Les derniers commits s'afficheront ici.</p>{/if}
      {:else if commits === null}
        <p class="muted small">Chargement…</p>
      {:else if "error" in commits}
        <p class="err small">{commits.error}</p>
      {:else if commits.length === 0}
        <p class="muted small">Aucun commit.</p>
      {:else}
        <ul class="commits">
          {#each commits as c (c.sha)}
            <li>
              <button class="tt" onclick={() => openUrl(c.url)} title="Ouvrir sur GitHub"><code>{c.sha}</code> <span class="tt-s">{c.message}</span></button>
              <span class="when">{c.date ? formatDay(c.date.slice(0, 10)) : ""}</span>
            </li>
          {/each}
        </ul>
      {/if}

    {:else if m.type === "links"}
      <ul class="links">
        {#each m.links ?? [] as l, i (l.url + i)}
          <li>
            <button class="tt" onclick={() => openUrl(l.url)} title={l.url}><Icon name="external-link" size={13} /> {l.label}</button>
            <button class="icon-btn del" onclick={() => updateModule(p, "links", { links: (m.links ?? []).filter((_, j) => j !== i) })}
              title="Retirer" aria-label="Retirer le lien {l.label}"><Icon name="x" size={13} /></button>
          </li>
        {/each}
      </ul>
      <form class="inline" onsubmit={(e) => addLink(e, p, m)}>
        <input bind:value={linkLabel} placeholder="Nom (optionnel)" aria-label="Nom du lien" />
        <input bind:value={linkUrl} placeholder="https://…" aria-label="Adresse du lien" spellcheck="false" />
        <button type="submit" disabled={!/^https?:\/\/\S+/i.test(linkUrl.trim())}><Icon name="plus" size={14} /></button>
      </form>

    {:else if m.type === "claude"}
      {#if p.folder && !editingFolder}
        <div class="folder">
          <code class="tt-s">{p.folder}</code>
          <button class="icon-btn" onclick={() => { editingFolder = true; folderInput = p.folder ?? ""; }} title="Changer de dossier" aria-label="Changer de dossier"><Icon name="settings" size={13} /></button>
        </div>
        <button class="small-btn wide" onclick={() => openClaude(p)}><Icon name="square-terminal" size={14} /> Ouvrir Claude dans ce dossier</button>
      {:else}
        <form class="inline" onsubmit={(e) => saveFolder(e, p)}>
          <input bind:value={folderInput} placeholder="~/projets/mon-projet" aria-label="Dossier du projet" spellcheck="false" />
          <button type="submit" disabled={!folderInput.trim()}>Lier</button>
          {#if editingFolder}<button type="button" onclick={() => (editingFolder = false)}>Annuler</button>{/if}
        </form>
      {/if}
    {/if}
  </div>
{/snippet}

{#if quickFor !== undefined}
  <QuickEntry categoryId={quickFor} onclose={() => (quickFor = undefined)} />
{/if}
{#if projectDialog}
  <ProjectDialog project={projectDialog.project} onsave={saveProject}
    ondelete={projectDialog.project ? removeProject : undefined} oncancel={() => (projectDialog = null)} />
{/if}
{#if taskDialog && open}
  <TaskDialog task={taskDialog.task} defaultProjectId={open.id} defaultMilestoneId={taskDialog.milestoneId}
    onsave={saveTask}
    ondelete={taskDialog.task ? () => { const id = taskDialog!.task!.id; taskDialog = null; run(() => deleteTask(id)); } : undefined}
    oncancel={() => (taskDialog = null)} />
{/if}
{#if eventDialog && open}
  <EventDialog initial={{ kind: "event", day: today(), start: 9 * 60, end: 10 * 60, projectId: open.id }}
    onsave={saveEvent} oncancel={() => (eventDialog = false)} />
{/if}

<style>
  .plinks { padding: 8px 12px; border-radius: var(--radius); }
  section { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: var(--view-max); width: 100%; margin: 0 auto; }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-radius: var(--radius); }
  .grow { flex: 1; }
  button:where(:not([class*="ui-"])) {
    display: inline-flex; align-items: center; gap: 6px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 6px 12px; cursor: pointer; font: inherit; font-size: 14px;
  }
  button:where(:not([class*="ui-"])):disabled { opacity: 0.4; cursor: default; }
  .primary { background: var(--accent); color: var(--on-accent); border-color: transparent; font-weight: 600; }
  .icon-btn { padding: 5px; border-color: transparent; background: none; color: var(--text-muted); }
  .icon-btn:hover { color: var(--text); background: var(--surface); }
  .muted { color: var(--text-muted); }
  .small { font-size: 13px; }
  .err { color: var(--error); }
  .accent { color: var(--accent); font-weight: 600; }
  code { font-family: var(--mono); font-size: 12px; }

  /* list */
  .empty {
    display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 48px; margin: auto;
    border-radius: var(--radius); color: var(--text-muted); text-align: center;
  }
  .cards {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px;
    flex: 1; overflow: auto; min-height: 0; padding: 2px; align-content: start;
  }
  .card {
    flex-direction: column; align-items: stretch; gap: 10px; padding: 16px; text-align: left;
    border-radius: var(--radius); font-size: 13px;
  }
  .card:hover { transform: translateY(-2px); }
  .head { display: flex; align-items: center; gap: 10px; }
  .pic { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: #fff; flex-shrink: 0; }
  .pic.big { width: 38px; height: 38px; border-radius: 10px; }
  .pname { flex: 1; font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .desc { color: var(--text-muted); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 0; }
  .bar { display: block; height: 6px; border-radius: 3px; background: var(--surface-strong); overflow: hidden; }
  .bar span, .mini-bar span { display: block; height: 100%; border-radius: inherit; transition: width 400ms var(--ease); }
  .meta { display: flex; flex-wrap: wrap; gap: 6px 14px; color: var(--text-muted); }
  .meta span { display: inline-flex; align-items: center; gap: 4px; }
  .late { color: var(--error) !important; }

  /* detail: overview of module cards, then a page per module */
  .crumb { padding: 0; border: none; background: none; color: var(--text-muted); font-size: 12px; justify-content: flex-start; }
  .crumb:hover { color: var(--accent); }
  .upgrade {
    display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; font-size: 14px;
    background: var(--accent-faint); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .upgrade :global(svg) { color: var(--accent); flex-shrink: 0; }
  .upgrade span { flex: 1; }
  .upgrade button { padding: 7px 14px; border-radius: 9px; border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .pdesc { margin: 0; padding: 0 4px; color: var(--text-muted); font-size: 14px; }
  .overview {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px;
    flex: 1; overflow: auto; min-height: 0; padding: 2px; align-content: start;
  }
  .sum {
    display: flex; flex-direction: column; gap: 10px; min-height: 150px; padding: 16px; border-radius: var(--radius);
    cursor: pointer; transition: transform 160ms var(--ease), border-color 160ms var(--ease);
  }
  .sum:hover, .sum:focus-visible { transform: translateY(-2px); border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); outline: none; }
  .sum-head { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--text-muted); }
  .sum-body { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .sum-body p { margin: 0; }
  .big { font-size: 26px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .big small { font-size: 13px; font-weight: 400; color: var(--text-muted); }
  .big-text { font-size: 15px; font-weight: 600; }
  .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .goal-line { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
  .mini-tabs { display: flex; gap: 4px; }
  .mini-tabs span { width: 22px; height: 8px; border-radius: 0 4px 4px 0; }
  .mini-days { display: flex; align-items: flex-end; gap: 4px; height: 34px; }
  .mini-days > span { flex: 1; height: 100%; display: flex; align-items: flex-end; background: var(--surface); border-radius: 3px; overflow: hidden; }
  .mini-days > span > span { display: block; width: 100%; }
  .sum .log { margin-top: auto; }
  .sum .link {
    align-self: flex-start; padding: 3px 9px; font-size: 12px; border-radius: 7px;
  }
  .open { display: inline-flex; align-items: center; gap: 2px; align-self: flex-end; font-size: 12px; color: var(--text-muted); }
  .sum:hover .open { color: var(--accent); }
  .page { flex: 1; min-height: 0; overflow: auto; padding: 2px; }
  .page > :global(.panel) { min-height: 100%; }
  .ph.bare { display: none; }
  /* detail (module pages) */
  .titles { display: flex; flex-direction: column; }
  .titles h2 { margin: 0; font-size: 18px; }
  .sub { color: var(--text-muted); font-size: 12px; font-family: var(--mono); }
  .panel { padding: 14px 16px; border-radius: var(--radius); }
  .grow-panel { flex: 1; }
  .ph { display: flex; align-items: center; gap: 10px; justify-content: space-between; margin-bottom: 8px; }
  .goals { gap: 12px; }
  .goals li { flex-direction: column; align-items: stretch; gap: 5px; }
  .gline { display: flex; align-items: center; gap: 8px; }
  .gname { flex: 1; font-weight: 600; display: flex; align-items: center; gap: 6px; }
  .gname :global(svg) { color: var(--warn); }
  .gval { font-variant-numeric: tabular-nums; color: var(--text-muted); font-size: 13px; }
  .gval strong { color: var(--text); font-size: 15px; }
  .goals .icon-btn { opacity: 0; padding: 3px; }
  .goals li:hover .icon-btn, .habits li:hover .icon-btn, .links li:hover .icon-btn { opacity: 1; }
  .goal-form { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--border); }
  .goal-form > input, .gf-row input {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px;
    color: var(--text); font: inherit; font-size: 13px; outline: none; min-width: 0;
  }
  .goal-form input:focus { border-color: var(--accent); }
  .gf-row { display: flex; align-items: center; gap: 6px; }
  .gf-row input[type="number"] { width: 90px; }
  .gf-row :global(.select) { flex: 1; min-width: 0; }
  .gf-row button { padding: 6px 9px; }
  .habits li { padding: 6px 8px; border-radius: 8px; background: var(--surface); flex-wrap: wrap; }
  .hname { font-weight: 600; }
  .hlast { flex-basis: 100%; padding-left: 26px; font-size: 12px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .habits .icon-btn, .links .icon-btn { opacity: 0; padding: 3px; margin-left: auto; }
  .links li { padding: 4px 2px; }
  .folder { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
  .folder code { color: var(--text); }
  .wide { width: 100%; justify-content: center; }
  .small-btn { padding: 3px 10px; font-size: 13px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { display: flex; align-items: center; gap: 8px; min-width: 0; }
  li input[type="checkbox"] { accent-color: var(--accent); width: 16px; height: 16px; flex-shrink: 0; }
  .ms li, .tasks li { padding: 6px 8px; border-radius: 8px; background: var(--surface); }
  .ms li.done .mt, .tasks li.done .tt { text-decoration: line-through; color: var(--text-muted); }
  .mt { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mini-bar { display: block; width: 60px; height: 5px; border-radius: 3px; background: var(--surface-strong); overflow: hidden; flex-shrink: 0; }
  .ms .icon-btn { opacity: 0; padding: 3px; }
  .ms li:hover .icon-btn { opacity: 1; }
  .ms .del:hover { color: var(--error); }
  .when { color: var(--text-muted); font-size: 12px; white-space: nowrap; }
  .group { margin: 10px 0 4px; font-size: 12px; font-weight: 600; color: var(--text-muted); }
  .pdot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .tt {
    flex: 1; min-width: 0; justify-content: flex-start; background: none; border: none; padding: 0; color: var(--text);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left;
  }
  .tt:hover { color: var(--accent); }
  .tt-s { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag { font-size: 11px; padding: 1px 8px; border-radius: 999px; background: var(--surface-strong); color: var(--text-muted); white-space: nowrap; }
  .agenda li, .notes li, .commits li { padding: 4px 2px; color: var(--text-muted); }
  .agenda li .tt-s, .commits .tt-s { color: var(--text); }
  .inline { display: flex; gap: 6px; margin-top: 8px; }
  .repo { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .repo .tt { flex: 0 1 auto; }
  .inline input {
    flex: 1; min-width: 0; background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 6px 10px; color: var(--text); font: inherit; font-size: 13px; outline: none; color-scheme: inherit;
  }
  .inline input[type="date"] { flex: 0 0 140px; }
  .inline input:focus { border-color: var(--accent); }
  .inline button { padding: 6px 9px; }
  .days { display: flex; gap: 8px; align-items: flex-end; height: 90px; margin: 6px 0 8px; }
  .day { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; }
  .dbar { flex: 1; width: 100%; max-width: 28px; display: flex; align-items: flex-end; background: var(--surface); border-radius: 6px; overflow: hidden; }
  .dbar span { display: block; width: 100%; border-radius: 6px; transition: height 400ms var(--ease); }
  .dl { font-size: 11px; color: var(--text-muted); }
  .ui-seg .n { color: var(--text-muted); font-variant-numeric: tabular-nums; }
</style>
