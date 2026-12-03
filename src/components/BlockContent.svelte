<script lang="ts">
  import NextBlock from "./home/NextBlock.svelte";
  import WeekBlock from "./home/WeekBlock.svelte";
  import HabitsBlock from "./home/HabitsBlock.svelte";
  import BudgetBlock from "./home/BudgetBlock.svelte";
  import MusicBlock from "./home/MusicBlock.svelte";
  import FollowupsBlock from "./home/FollowupsBlock.svelte";
  import GoalsBlock from "./home/GoalsBlock.svelte";
  import FocusBlock from "./home/FocusBlock.svelte";
  import JournalBlock from "./home/JournalBlock.svelte";
  import { clock, useClock } from "../lib/now.svelte";
  import { onMount } from "svelte";
  import { marked } from "marked";
  import DOMPurify from "dompurify";
  import Icon from "./Icon.svelte";
  import RecentEntries from "./RecentEntries.svelte";
  import TaskList from "./TaskList.svelte";
  import Streaks from "./Streaks.svelte";
  import ActivitySummary from "./ActivitySummary.svelte";
  import AgendaToday from "./AgendaToday.svelte";
  import StatsBlock from "./StatsBlock.svelte";
  import { app, guard, reloadEntries, reloadTasks, say } from "../lib/app.svelte";
  import { deleteEntry, listRecentEntries, restoreEntry, type RecentEntry } from "../lib/db/entries";
  import { addTask, ensureTaskCategory, listProjectTasks, type Task } from "../lib/db/tasks";
  import { getNoteMeta, listNotes, readNote, saveNoteSafe, type NoteMeta } from "../lib/db/notes";
  import { parseTaskArgs } from "../lib/parsing/task";
  import { findProject } from "../lib/projects/projects";
  import { formatDate, formatTime } from "../lib/clock";
  import { addDays, daysBetween, formatDay, startOfDayIso, today } from "../lib/dates";
  import { blockTitle, type Block, type BlockOptions } from "../lib/dashboard/layout";
  import { nextMilestone, progressOf, sortMilestones } from "../lib/projects/projects";

  // Content of one home block, also shown alone in a screen widget.
  // The parent must be a size container (container-type: size) for the clock.
  let { block, hideTitle = false, editable = true, onoptions }: {
    block: Block;
    /** The screen widget shows the title in its own header. */
    hideTitle?: boolean;
    /** Post-it text can be typed (not in a screen widget: only the main window saves). */
    editable?: boolean;
    onoptions?: (options: BlockOptions) => void;
  } = $props();

  const o = $derived(block.options);
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");

  // ------------------------------------------------------------ clock
  // Shared clock (one timer for every block); every second only for a clock block.
  const now = $derived(clock.now);
  onMount(() => useClock(block.type === "clock"));
  const seconds = $derived(o.seconds === true);

  // ------------------------------------------------------------ tasks
  const tasks = $derived.by(() => {
    if (block.type !== "tasks") return [];
    const t = today(now);
    let list = app.tasks;
    const scope = str("scope") || "today";
    if (scope === "today") {
      list = list.filter((x) => (x.doneAt ? x.doneAt >= startOfDayIso(now) : !x.plannedFor || x.plannedFor <= t));
    } else if (scope === "open") {
      list = list.filter((x) => x.status !== "done");
    } else if (scope === "overdue") {
      list = list.filter((x) => x.status !== "done" && x.dueDate !== null && x.dueDate < t);
    }
    if (str("project")) list = list.filter((x) => x.projectId === str("project"));
    if (str("category")) list = list.filter((x) => x.categoryId === str("category"));
    return [...list].sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || a.priority - b.priority);
  });
  /** "Du jour" scope: today's tasks, then the week's, then those done today. */
  const groups = $derived.by(() => {
    if (block.type !== "tasks" || (str("scope") || "today") !== "today") return null;
    const t = today(now);
    const week = addDays(t, 7);
    let all = app.tasks;
    if (str("project")) all = all.filter((x) => x.projectId === str("project"));
    if (str("category")) all = all.filter((x) => x.categoryId === str("category"));
    const open = all.filter((x) => x.status !== "done");
    const todays = open.filter((x) => !x.plannedFor || x.plannedFor <= t);
    const soon = open.filter((x) => !todays.includes(x) && ((x.plannedFor && x.plannedFor <= week) || (x.dueDate && x.dueDate <= week)));
    const done = all.filter((x) => x.doneAt && x.doneAt >= startOfDayIso(now));
    const byPrio = (a: Task, b: Task) => a.priority - b.priority;
    return [
      { label: "Aujourd'hui", list: [...todays].sort(byPrio) },
      { label: "Cette semaine", list: [...soon].sort(byPrio) },
      { label: "Fait aujourd'hui", list: done },
    ].filter((g) => g.list.length);
  });
  const tasksEmpty = $derived(
    str("scope") === "overdue" ? "Aucune tâche en retard." : str("scope") === "open" ? "Rien à faire." : "Aucune tâche aujourd'hui.",
  );

  // ------------------------------------------------------------ projects
  let projectTasks = $state<Task[]>([]);
  $effect(() => {
    if (block.type !== "project" && block.type !== "projects") return;
    void app.tasks; // reload when tasks change
    const id = block.type === "project" ? str("project") : undefined;
    if (block.type === "project" && !id) return;
    guard(() => listProjectTasks(id)).then((l) => (projectTasks = l ?? []));
  });
  const project = $derived(block.type === "project" ? app.projects.find((p) => p.id === str("project")) : undefined);
  const activeProjects = $derived(app.projects.filter((p) => p.status === "active"));

  function openProject(id: string) {
    app.openProjectId = id;
    app.view = "projects";
  }

  // ------------------------------------------------------------ notes
  let notes = $state<NoteMeta[]>([]);
  let pinned = $state<{ title: string; body: string; html: string } | null | undefined>(undefined);
  let editingNote = $state(false);
  let noteText = $state("");
  /** The pinned note's file text when read (base of the next save). */
  let noteBase: string | null = null;
  $effect(() => {
    void app.agendaVersion; // bumped by the screen widgets' refresh
    if (block.type === "notes") {
      const folder = str("folder");
      guard(() => listNotes()).then((l) => (notes = (l ?? []).filter((n) => !folder || n.folder === folder).slice(0, 12)));
    } else if (block.type === "note") {
      const id = str("note");
      if (!id) { pinned = null; return; }
      // The file itself (not the search index): the same text the editor saves.
      guard(async () => {
        const meta = await getNoteMeta(id);
        return meta ? { title: meta.title, body: await readNote(meta.path) } : null;
      }).then((n) => {
        if (editingNote) return; // do not replace what is being typed
        noteBase = n?.body ?? null;
        pinned = n ? { title: n.title, body: n.body, html: DOMPurify.sanitize(marked.parse(n.body, { async: false })) } : null;
      });
    }
  });

  // Pinned note: "Modifier" switches to the Markdown text, saved as you type.
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  function startEditNote() {
    noteText = pinned?.body ?? "";
    editingNote = true;
  }
  function typeNote(text: string) {
    noteText = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => saveNoteText(text), 600);
  }
  async function saveNoteText(text: string) {
    const id = str("note");
    await guard(async () => {
      const meta = await getNoteMeta(id);
      if (!meta) throw new Error("Note introuvable.");
      const r = await saveNoteSafe(meta, text, noteBase);
      noteBase = r.base;
      // Changed elsewhere meanwhile: ours went to a copy, show the file's text.
      const shown = r.conflictCopy ? r.base : text;
      if (r.conflictCopy) { noteText = shown; say(`Note changée ailleurs : ta version est dans « ${r.conflictCopy.title} ».`, "info"); }
      pinned = { title: meta.title, body: shown, html: DOMPurify.sanitize(marked.parse(shown, { async: false })) };
    });
  }
  async function stopEditNote() {
    clearTimeout(noteTimer);
    await saveNoteText(noteText);
    editingNote = false;
  }

  // Tasks: quick add, with the block's project/category (and #, !, @, +).
  let newTask = $state("");
  async function quickAdd(e: SubmitEvent) {
    e.preventDefault();
    const parsed = parseTaskArgs(newTask);
    if ("error" in parsed) { say(parsed.error, "error"); return; }
    newTask = "";
    await guard(async () => {
      const project = parsed.project ? findProject(parsed.project, app.projects) : undefined;
      const categoryId = parsed.category ? await ensureTaskCategory(parsed.category) : str("category") || null;
      await addTask({
        title: parsed.title, dueDate: parsed.dueDate, priority: parsed.priority ?? 2, categoryId,
        projectId: project?.id ?? (str("project") || null),
      });
      await reloadTasks();
    });
  }

  function openNote(id: string) {
    app.openNoteId = id;
    app.view = "notes";
  }

  // ------------------------------------------------------------ habits
  let entries = $state<RecentEntry[]>([]);
  $effect(() => {
    if (block.type !== "entries") return;
    const cat = str("category");
    void app.recent; // reload after a new entry
    guard(() => listRecentEntries(cat ? 60 : 12)).then((l) => (entries = (l ?? []).filter((e) => !cat || e.categoryId === cat).slice(0, 12)));
  });

  async function remove(entryId: string) {
    const ok = await guard(async () => {
      await deleteEntry(entryId);
      await reloadEntries();
      return true;
    });
    if (ok) say("Retiré du journal.", "ok", { label: "Annuler", run: () => guard(async () => { await restoreEntry(entryId); await reloadEntries(); }) });
  }

  // ------------------------------------------------------------ post-it
  let memoTimer: ReturnType<typeof setTimeout> | undefined;
  function typeMemo(text: string) {
    clearTimeout(memoTimer);
    memoTimer = setTimeout(() => onoptions?.({ ...block.options, text }), 500);
  }
</script>

{#if !hideTitle && block.type !== "clock" && block.type !== "next"}
  <h2 class="btitle">{blockTitle(block)}</h2>
{/if}

{#if block.type === "clock"}
  <div class="clock">
    <div class="time">{formatTime(now)}{#if seconds}<span class="sec">:{String(now.getSeconds()).padStart(2, "0")}</span>{/if}</div>
    <div class="date">{formatDate(now)}</div>
  </div>
{:else if block.type === "next"}
  <NextBlock />
{:else if block.type === "week"}
  <WeekBlock />
{:else if block.type === "habits"}
  <HabitsBlock />
{:else if block.type === "budget"}
  <BudgetBlock />
{:else if block.type === "music"}
  <MusicBlock />
{:else if block.type === "followups"}
  <FollowupsBlock />
{:else if block.type === "goals"}
  <GoalsBlock />
{:else if block.type === "focus"}
  <FocusBlock />
{:else if block.type === "journal"}
  <JournalBlock />
{:else if block.type === "agenda"}
  <AgendaToday range={str("range") || "today"} bare />
{:else if block.type === "tasks"}
  {#if groups}
    {#if groups.length === 0}<p class="ui-empty"><b>Rien d'urgent aujourd'hui</b>Ajoute une tâche ci-dessous ou avec <code>/tache</code></p>{/if}
    {#each groups as g (g.label)}
      <p class="group"><span>{g.label}</span><span>{g.list.length}</span></p>
      <TaskList tasks={g.list} compact />
    {/each}
  {:else if tasks.length}<TaskList {tasks} compact />{:else}<p class="empty">{tasksEmpty}</p>{/if}
  <form class="quick" onsubmit={quickAdd}>
    <Icon name="plus" size={14} />
    <input bind:value={newTask} placeholder="Ajouter une tâche… (#catégorie !haute @demain)" aria-label="Ajouter une tâche" />
  </form>
{:else if block.type === "project"}
  {#if !project}
    <p class="empty">Choisis un projet dans les réglages du bloc.</p>
  {:else}
    {@const prog = progressOf(projectTasks)}
    {@const next = nextMilestone(sortMilestones(app.milestones.filter((m) => m.projectId === project.id)))}
    <button class="phead" onclick={() => openProject(project.id)}>
      <span class="pic" style:background={project.color}>{#if project.icon}<Icon name={project.icon} size={14} />{/if}</span>
      <span class="pname">{project.name}</span>
      <span class="muted">{prog.pct} %</span>
    </button>
    <span class="bar"><span style:width="{prog.pct}%" style:background={project.color}></span></span>
    <p class="muted small">{prog.done}/{prog.total} tâches{next ? ` · prochain jalon : ${next.title}${next.dueDate ? ` (${formatDay(next.dueDate)})` : ""}` : ""}</p>
    {@const open = projectTasks.filter((t) => t.status !== "done").sort((a, b) => a.priority - b.priority).slice(0, 6)}
    {#if open.length}<TaskList tasks={open} compact />{/if}
  {/if}
{:else if block.type === "projects"}
  {#if activeProjects.length === 0}
    <p class="empty">Aucun projet en cours. <code>/projet …</code></p>
  {:else}
    <ul class="plist">
      {#each activeProjects as p (p.id)}
        {@const prog = progressOf(projectTasks.filter((t) => t.projectId === p.id))}
        <li>
          <button class="phead" onclick={() => openProject(p.id)}>
            <span class="pic" style:background={p.color}>{#if p.icon}<Icon name={p.icon} size={13} />{/if}</span>
            <span class="pname">{p.name}</span>
            {#if p.dueDate}
              {@const left = daysBetween(today(now), p.dueDate)}
              <span class="ui-badge" class:warn={left >= 0 && left <= 14} class:danger={left < 0}>{left < 0 ? `${-left} j de retard` : left === 0 ? "aujourd'hui" : `J-${left}`}</span>
            {/if}
            <span class="muted">{prog.done}/{prog.total}</span>
          </button>
          <span class="bar"><span style:width="{prog.pct}%" style:background={p.color}></span></span>
        </li>
      {/each}
    </ul>
  {/if}
{:else if block.type === "notes"}
  {#if notes.length === 0}
    <p class="empty">Aucune note{str("folder") ? ` dans « ${str("folder")} »` : ""}.</p>
  {:else}
    <ul class="nlist">
      {#each notes as n (n.id)}
        <li><button onclick={() => openNote(n.id)}><Icon name="file-text" size={13} /><span>{n.title}</span></button></li>
      {/each}
    </ul>
  {/if}
{:else if block.type === "note"}
  {#if pinned === null}
    <p class="empty">Choisis une note dans les réglages du bloc.</p>
  {:else if pinned}
    {#if editingNote}
      <textarea class="memo note-edit" value={noteText} oninput={(e) => typeNote(e.currentTarget.value)}></textarea>
      <button class="note-btn" onclick={stopEditNote}><Icon name="check" size={13} /> Terminé</button>
    {:else}
      <button class="note-btn" onclick={startEditNote} title="Écrire dans la note"><Icon name="notebook-pen" size={13} /> Modifier</button>
      <!-- Sanitized with DOMPurify. -->
      <div class="md">{@html pinned.html}</div>
    {/if}
  {/if}
{:else if block.type === "memo"}
  {#if editable}
    <textarea class="memo" placeholder="Écris ici…" value={str("text")} oninput={(e) => typeMemo(e.currentTarget.value)}></textarea>
  {:else}
    <p class="memo-ro">{str("text") || "Post-it vide."}</p>
  {/if}
{:else if block.type === "streaks"}
  {#if app.streaks.length}<Streaks />{:else}<p class="empty">Aucune série. Note une habitude deux jours de suite.</p>{/if}
  <button class="log" onclick={() => (app.quickEntry = null)}><Icon name="check" size={13} /> Noter une habitude</button>
{:else if block.type === "entries"}
  <RecentEntries {entries} categories={app.categories} ondelete={remove} bare />
  <button class="log" onclick={() => (app.quickEntry = str("category") || null)}><Icon name="check" size={13} /> Noter</button>
{:else if block.type === "activity"}
  <ActivitySummary bare />
{:else if block.type === "stats"}
  <StatsBlock period={str("period") === "month" ? "month" : "week"} />
{/if}

<style>
  .btitle { font-size: 13px; font-weight: 600; color: var(--text-muted); margin: 12px 0 10px; padding-right: 56px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .clock { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .time { font-size: clamp(24px, min(40cqh, 18cqw), 96px); font-weight: 200; letter-spacing: 2px; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .sec { font-size: 0.45em; color: var(--text-muted); }
  .date { color: var(--text-muted); font-size: clamp(12px, 10cqh, 18px); }
  .empty, .muted { color: var(--text-muted); }
  .small { font-size: 12px; margin: 6px 0 10px; }
  code { font-family: var(--mono); color: var(--text); }
  button { background: none; border: none; padding: 0; color: inherit; font: inherit; cursor: pointer; text-align: left; }
  .phead { display: flex; align-items: center; gap: 8px; width: 100%; }
  .phead:hover .pname { color: var(--accent); }
  .pic { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; color: #fff; flex-shrink: 0; }
  .pname { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar { display: block; height: 6px; border-radius: 3px; background: var(--surface-strong); overflow: hidden; margin-top: 8px; }
  .bar span { display: block; height: 100%; border-radius: inherit; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .plist li { padding: 8px 10px; background: var(--surface); border-radius: 8px; }
  .plist .bar { margin-top: 6px; height: 4px; }
  .nlist button {
    display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; border-radius: 8px; background: var(--surface);
  }
  .nlist button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nlist button:hover { color: var(--accent); }
  .md { font-size: 14px; line-height: 1.5; }
  .md :global(h1) { font-size: 18px; margin: 0 0 8px; }
  .md :global(h2) { font-size: 15px; margin: 12px 0 6px; }
  .md :global(h3) { font-size: 14px; margin: 10px 0 4px; }
  .md :global(p), .md :global(ul), .md :global(ol) { margin: 0 0 8px; }
  .md :global(ul), .md :global(ol) { padding-left: 20px; }
  .md :global(code) { font-family: var(--mono); font-size: 12px; background: var(--surface); padding: 1px 4px; border-radius: 4px; }
  .md :global(a) { color: var(--accent); }
  .memo {
    width: 100%; height: calc(100% - 4px); min-height: 60px; resize: none; border: none; outline: none; background: none;
    color: var(--text); font: inherit; font-size: 15px; line-height: 1.5;
  }
  .log {
    display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; padding: 5px 11px; border-radius: 8px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
  }
  .log:hover { border-color: var(--accent); }
  .memo-ro { margin: 0; white-space: pre-wrap; font-size: 15px; line-height: 1.5; }
  .note-edit { font-family: var(--mono); font-size: 13px; min-height: 160px; height: calc(100% - 40px); }
  .note-btn {
    display: inline-flex; align-items: center; gap: 5px; float: right; margin: 0 0 6px 8px; padding: 3px 9px;
    border-radius: 7px; background: var(--surface); border: 1px solid var(--border); color: var(--text-muted); font-size: 12px;
  }
  .note-btn:hover { color: var(--text); }
  .quick {
    display: flex; align-items: center; gap: 8px; margin-top: 8px; padding: 6px 10px; border-radius: 8px;
    border: 1px dashed var(--border); color: var(--text-muted);
  }
  .quick:focus-within { border-style: solid; border-color: var(--accent); }
  .quick input { flex: 1; min-width: 0; background: none; border: none; outline: none; color: var(--text); font: inherit; font-size: 13px; }
  .group {
    display: flex; justify-content: space-between; margin: 10px 2px 6px; font: 600 var(--fs-2xs) var(--font);
    text-transform: uppercase; letter-spacing: 0.07em; color: var(--text-muted);
  }
  .group:first-of-type { margin-top: 0; }
</style>
