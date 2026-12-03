<script lang="ts">
  import { loadTaskBadges } from "../lib/links/badges.svelte";
  import { focusOnMount } from "../lib/ui/focus";
  import Icon from "../components/Icon.svelte";
  import { flip } from "svelte/animate";
  import { crossfade, scale } from "svelte/transition";

  // A card moved to another column flies there; others slide into place.
  const [send, receive] = crossfade({
    duration: 280,
    fallback: (node) => scale(node, { start: 0.94, duration: 180 }),
  });
  import { onMount } from "svelte";
  import TaskCard from "../components/TaskCard.svelte";
  import TaskDialog, { type TaskForm } from "../components/TaskDialog.svelte";
  import { app, guard, reloadTasks, say } from "../lib/app.svelte";
  import {
    addTask, deleteTaskCategory, deleteTasks, ensureTaskCategory, setTasksCategory, setTasksPriority,
    setTasksStatus, updateTask, type Task,
  } from "../lib/db/tasks";
  import { dueTone, groupByDue, groupByStatus, nextPriority, priorityOf, PRIORITIES, STATUSES, type Priority, type TaskStatus } from "../lib/tasks/board";
  import { setTaskDone } from "../lib/db/tasks";
  import { formatDay } from "../lib/dates";
  import { clock } from "../lib/now.svelte";
  import { onEscape } from "../lib/overlay";
  import Select from "../components/Select.svelte";

  const ALL = "__all__";
  const NONE = "__none__";

  let filter = $state<string>(ALL); // ALL, NONE or a category id
  // Board (columns by status) or list by due date; remembered.
  const MODE_KEY = "lifeos.tasks.mode";
  let mode = $state<"board" | "due">((() => { try { return localStorage.getItem(MODE_KEY) === "due" ? "due" : "board"; } catch { return "board"; } })());
  $effect(() => { try { localStorage.setItem(MODE_KEY, mode); } catch { /* private storage */ } });
  let selected = $state<Set<string>>(new Set());
  let editing = $state<Task | null>(null);
  // Opened from the Ctrl+K palette.
  $effect(() => {
    const id = app.openTaskId;
    if (!id) return;
    const t = app.tasks.find((x) => x.id === id);
    if (t) { editing = t; app.openTaskId = null; }
  });
  let creating = $state<TaskStatus | null>(null);
  let dropTarget = $state<TaskStatus | null>(null);
  let newCatMode = $state(false);
  let newCatName = $state("");
  let confirmBulkDelete = $state(false);
  let confirmCatDelete = $state<string | null>(null);

  // Project filter (set from a project page too): "" = every task.
  const byProject = $derived(app.taskProjectFilter ? app.tasks.filter((t) => t.projectId === app.taskProjectFilter) : app.tasks);
  const visible = $derived(
    filter === ALL ? byProject
    : filter === NONE ? byProject.filter((t) => !t.categoryId)
    : byProject.filter((t) => t.categoryId === filter),
  );
  const columns = $derived(groupByStatus(visible));
  const dueGroups = $derived(groupByDue(visible, clock.today));

  /** Tick or untick; ticking offers "Annuler". */
  async function setDone(t: Task, done: boolean) {
    await run(() => setTaskDone(t.id, done));
    if (done) say(`« ${t.title} » faite.`, "ok", { label: "Annuler", run: () => run(() => setTaskDone(t.id, false)) });
  }

  // Ctrl+N: new task (anywhere, even from the command bar); N alone when not typing.
  function onWindowKey(e: KeyboardEvent) {
    if (e.key.toLowerCase() !== "n" || e.altKey || editing || creating) return;
    const el = e.target as HTMLElement;
    const typing = !!el.closest("input, textarea, [contenteditable], .xterm");
    if (!(e.ctrlKey || e.metaKey) && typing) return;
    e.preventDefault();
    creating = "todo";
  }
  const selecting = $derived(selected.size > 0);
  const count = (id: string | null) => app.tasks.filter((t) => t.categoryId === id && t.status !== "done").length;

  // Escape: first clears the selection, then (App) closes the overlay.
  // Badges of linked clients and goals on the cards.
  $effect(() => {
    void app.linksVersion;
    void app.goalsVersion;
    void app.tasks;
    loadTaskBadges().catch(() => {});
  });

  onMount(() => onEscape(() => {
    if (selected.size === 0) return false;
    clearSelection();
    return true;
  }));

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => { await action(); await reloadTasks(); });
  };

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    selected = next;
    confirmBulkDelete = false;
  }

  function clearSelection() {
    selected = new Set();
    confirmBulkDelete = false;
  }

  function selectColumn(status: TaskStatus) {
    selected = new Set([...selected, ...columns[status].map((t) => t.id)]);
  }

  // ----- drag & drop between columns (moves the whole selection if the card is selected)
  function dragStart(e: DragEvent, task: Task) {
    const ids = selected.has(task.id) ? [...selected] : [task.id];
    e.dataTransfer?.setData("text/plain", JSON.stringify(ids));
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }

  async function drop(e: DragEvent, status: TaskStatus) {
    e.preventDefault();
    dropTarget = null;
    let ids: string[] = [];
    try { ids = JSON.parse(e.dataTransfer?.getData("text/plain") ?? "[]"); } catch { return; }
    if (!Array.isArray(ids) || ids.length === 0) return;
    await run(() => setTasksStatus(ids, status));
    if (ids.length > 1) clearSelection();
  }

  // ----- bulk actions
  async function bulkStatus(status: TaskStatus) {
    const n = selected.size;
    await run(() => setTasksStatus([...selected], status));
    say(`${n} tâche(s) → ${STATUSES.find((s) => s.id === status)!.label}.`);
    clearSelection();
  }
  async function bulkPriority(p: Priority) {
    await run(() => setTasksPriority([...selected], p));
    clearSelection();
  }
  async function bulkCategory(value: string) {
    const id = value === NONE ? null : value;
    await run(() => setTasksCategory([...selected], id));
    clearSelection();
  }
  async function bulkDelete() {
    if (!confirmBulkDelete) { confirmBulkDelete = true; return; }
    const n = selected.size;
    await run(() => deleteTasks([...selected]));
    say(`${n} tâche(s) supprimée(s).`);
    clearSelection();
  }

  // ----- dialog
  async function categoryIdOf(f: TaskForm): Promise<string | null> {
    return f.newCategory ? ensureTaskCategory(f.newCategory) : f.categoryId;
  }

  async function saveForm(f: TaskForm) {
    const task = editing;
    const status = creating;
    if (!f.again) {
      editing = null;
      creating = null;
    }
    await run(async () => {
      const categoryId = await categoryIdOf(f);
      if (task) {
        await updateTask(task.id, {
          title: f.title, dueDate: f.dueDate, categoryId, priority: f.priority, projectId: f.projectId, milestoneId: f.milestoneId,
        });
        if (f.status !== task.status) await setTasksStatus([task.id], f.status);
      } else if (status) {
        await addTask({
          title: f.title, dueDate: f.dueDate, categoryId, priority: f.priority, status: f.status,
          projectId: f.projectId, milestoneId: f.milestoneId,
        });
        if (f.again) say(`« ${f.title} » ajoutée. Suivante ?`, "ok");
      }
    });
  }

  async function deleteEditing() {
    const task = editing;
    editing = null;
    if (task) await run(() => deleteTasks([task.id]));
  }

  // ----- categories
  async function addCategory() {
    const name = newCatName.trim();
    newCatMode = false;
    newCatName = "";
    if (!name) return;
    const id = await guard(() => ensureTaskCategory(name));
    await reloadTasks();
    if (id) filter = id;
  }

  async function removeCategory(id: string) {
    if (confirmCatDelete !== id) { confirmCatDelete = id; return; }
    confirmCatDelete = null;
    await run(() => deleteTaskCategory(id));
    if (filter === id) filter = ALL;
    say("Catégorie supprimée, ses tâches sont maintenant sans catégorie.");
  }
</script>

<svelte:window onkeydown={onWindowKey} />

<section class="board">
  <div class="filters glass">
    <span class="ui-seg" role="group" aria-label="Affichage">
      <button aria-pressed={mode === "board"} onclick={() => (mode = "board")}><Icon name="layout-dashboard" size={13} /> Tableau</button>
      <button aria-pressed={mode === "due"} onclick={() => (mode = "due")}><Icon name="alarm-clock" size={13} /> Par échéance</button>
    </span>
    <span class="vsep" aria-hidden="true"></span>
    <button class="chip" class:active={filter === ALL} onclick={() => (filter = ALL)}>Toutes</button>
    {#each app.taskCategories as c (c.id)}
      <span class="chip-wrap">
        <button class="chip" class:active={filter === c.id} onclick={() => (filter = c.id)}>
          <span class="dot" style:background={c.color}></span>{c.name}<span class="n">{count(c.id)}</span>
        </button>
        <button class="chip-x" class:confirm={confirmCatDelete === c.id} onclick={() => removeCategory(c.id)}
          onblur={() => (confirmCatDelete = null)}
          title="Supprimer la catégorie" aria-label="Supprimer la catégorie {c.name}">
          {#if confirmCatDelete === c.id}Supprimer ?{:else}<Icon name="x" size={12} />{/if}
        </button>
      </span>
    {/each}
    <button class="chip" class:active={filter === NONE} onclick={() => (filter = NONE)}>
      <span class="muted">Sans catégorie</span><span class="n">{count(null)}</span>
    </button>
    {#if newCatMode}
      <input class="cat-input" placeholder="Nom de la catégorie" bind:value={newCatName} use:focusOnMount
        onkeydown={(e) => { if (e.key === "Enter") addCategory(); if (e.key === "Escape") { e.stopPropagation(); newCatMode = false; } }}
        onblur={addCategory} />
    {:else}
      <button class="chip add" onclick={() => (newCatMode = true)}><Icon name="plus" size={13} /> Catégorie</button>
    {/if}
    <span class="grow"></span>
    {#if app.projects.length}
      <Select label="Projet" bind:value={app.taskProjectFilter} options={[
        { value: "", label: "Tous les projets" },
        ...app.projects.map((p) => ({ value: p.id, label: p.name, color: p.color })),
      ]} />
    {/if}
    <button class="ui-btn primary" onclick={() => (creating = "todo")} title="Nouvelle tâche (Ctrl+N)"><Icon name="plus" size={15} /> Nouvelle tâche <span class="kbd-on">Ctrl N</span></button>
  </div>

  {#if mode === "due"}
    <div class="duelist glass scrolls">
      {#each dueGroups as g (g.id)}
        <p class="dgroup" class:late={g.id === "late"}><span>{g.label}</span><span>{g.tasks.length}</span></p>
        {#each g.tasks as t (t.id)}
          {@const cat = app.taskCategories.find((c) => c.id === t.categoryId)}
          {@const proj = app.projects.find((p) => p.id === t.projectId)}
          <div class="drow" role="button" tabindex="0" onclick={() => (editing = t)} onkeydown={(e) => { if (e.key === "Enter") editing = t; }}>
            <button class="ui-check" role="checkbox" aria-checked={false} aria-label="Terminer « {t.title} »"
              onclick={(e) => { e.stopPropagation(); setDone(t, true); }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M20 6 9 17l-5-5" /></svg>
            </button>
            <span class="pdot" style:background={priorityOf(t.priority).color} title="Priorité {priorityOf(t.priority).label.toLowerCase()}"></span>
            <span class="dtitle">{t.title}{#if t.status === "doing"} <span class="ui-badge">en cours</span>{/if}</span>
            {#if cat}<span class="dcat"><i style:background={cat.color}></i>{cat.name}</span>{/if}
            {#if proj}<span class="dproj" style:color={proj.color}>+{proj.slug}</span>{/if}
            {#if t.dueDate}<span class="ui-badge {dueTone(t.dueDate, clock.today)}">{formatDay(t.dueDate)}</span>{/if}
          </div>
        {/each}
      {:else}
        <div class="ui-empty"><b>Rien à faire</b>Ajoute une tâche avec <span class="ui-kbd">Ctrl N</span> ou <code>/tache</code></div>
      {/each}
    </div>
  {:else}
  <div class="columns">
    {#each STATUSES as col (col.id)}
      <div class="column glass" class:drop={dropTarget === col.id} role="list" aria-label={col.label}
        ondragover={(e) => { e.preventDefault(); dropTarget = col.id; }}
        ondragleave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) dropTarget = null; }}
        ondrop={(e) => drop(e, col.id)}>
        <header>
          <h2>{col.label} <span class="n">{columns[col.id].length}</span></h2>
          <div class="col-actions">
            {#if columns[col.id].length}
              <button class="mini" onclick={() => selectColumn(col.id)} title="Tout sélectionner" aria-label="Tout sélectionner"><Icon name="square-check" size={14} /></button>
            {/if}
            <button class="mini" onclick={() => (creating = col.id)} title="Ajouter une tâche ici" aria-label="Ajouter dans {col.label}"><Icon name="plus" size={15} /></button>
          </div>
        </header>
        <div class="cards">
          {#each columns[col.id] as t (t.id)}
            <div class="slot" in:receive={{ key: t.id }} out:send={{ key: t.id }} animate:flip={{ duration: 280 }}>
              <TaskCard task={t} selected={selected.has(t.id)} {selecting}
                onselect={() => toggle(t.id)}
                onopen={() => (editing = t)}
                oncycle={() => run(() => setTasksPriority([t.id], nextPriority(t.priority)))}
                ondone={(d) => setDone(t, d)}
                ondragstart={(e) => dragStart(e, t)} />
            </div>
          {:else}
            <p class="empty">{col.id === "done" ? "Rien de fini ces 7 derniers jours." : "Glisse une tâche ici."}</p>
          {/each}
        </div>
      </div>
    {/each}
  </div>
  {/if}

  {#if selecting}
    <div class="selbar glass-strong anim-drop" role="toolbar" aria-label="Actions sur la sélection">
      <strong>{selected.size} sélectionnée{selected.size > 1 ? "s" : ""}</strong>
      <span class="sep"></span>
      {#each STATUSES as s (s.id)}
        <button onclick={() => bulkStatus(s.id)}><Icon name="arrow-right" size={13} /> {s.label}</button>
      {/each}
      <Select up label="Priorité" mode="action" placeholder="Priorité…"
        onchange={(v) => bulkPriority(Number(v) as Priority)}
        options={PRIORITIES.map((p) => ({ value: String(p.id), label: p.label, color: p.color }))} />
      <Select up label="Catégorie" mode="action" placeholder="Catégorie…" onchange={bulkCategory} options={[
        ...app.taskCategories.map((c) => ({ value: c.id, label: c.name, color: c.color })),
        { value: NONE, label: "Sans catégorie" },
      ]} />
      <button class="danger" onclick={bulkDelete}>{#if confirmBulkDelete}Confirmer la suppression{:else}<Icon name="trash-2" size={14} /> Supprimer{/if}</button>
      <span class="grow"></span>
      <button class="ghost" onclick={clearSelection}>Annuler (Échap)</button>
    </div>
  {/if}
</section>

{#if editing}
  <TaskDialog task={editing} onsave={saveForm} ondelete={deleteEditing} oncancel={() => (editing = null)} />
{:else if creating}
  <TaskDialog defaultStatus={creating} defaultCategoryId={filter === ALL || filter === NONE ? null : filter}
    defaultProjectId={app.taskProjectFilter || null}
    onsave={saveForm} oncancel={() => (creating = null)} />
{/if}

<style>
  .board { display: flex; flex-direction: column; gap: 14px; height: 100%; min-height: 0; max-width: var(--view-max); width: 100%; margin: 0 auto; }
  .filters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; border-radius: var(--radius); }
  .chip-wrap { display: inline-flex; align-items: center; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 999px; padding: 4px 12px; cursor: pointer; font: inherit; font-size: 13px;
  }
  .chip.active { border-color: var(--accent); background: var(--surface-strong); }
  .chip.add { border-style: dashed; color: var(--text-muted); }
  .chip-x {
    background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 14px;
    padding: 0 6px; opacity: 0; transition: opacity 0.1s;
  }
  .chip-wrap:hover .chip-x, .chip-x:focus-visible, .chip-x.confirm { opacity: 1; }
  .chip-x:hover, .chip-x.confirm { color: var(--error); font-size: 12px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; }
  .n { color: var(--text-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .muted { color: var(--text-muted); }
  .cat-input {
    background: var(--surface); border: 1px solid var(--accent); border-radius: 999px;
    padding: 4px 12px; color: var(--text); font: inherit; font-size: 13px; outline: none; width: 180px;
  }
  .grow { flex: 1; }
  .new {
    background: var(--accent); color: var(--on-accent); border: none; border-radius: 8px;
    padding: 7px 14px; font: inherit; font-weight: 600; cursor: pointer;
  }
  /* "À faire" gets the most room, "Fait" the least. */
  .columns { display: grid; grid-template-columns: minmax(240px, 1.35fr) minmax(220px, 1fr) minmax(200px, 0.8fr); gap: var(--sp-3); flex: 1; min-height: 0; }
  .vsep { width: 1px; height: 20px; background: var(--border); margin: 0 4px; }
  .kbd-on { padding: 0 5px; border-radius: 5px; border: 1px solid color-mix(in srgb, var(--on-accent) 35%, transparent); font: 500 var(--fs-2xs) var(--mono); line-height: 16px; }
  .duelist { flex: 1; min-height: 0; overflow: auto; padding: var(--sp-3) var(--sp-4); border-radius: var(--radius); }
  .dgroup {
    display: flex; justify-content: space-between; max-width: 900px; margin: 14px 0 6px; padding: 0 8px;
    font: 600 var(--fs-2xs) var(--font); text-transform: uppercase; letter-spacing: 0.07em; color: var(--text-muted);
  }
  .dgroup:first-child { margin-top: 0; }
  .dgroup.late { color: var(--error); }
  .drow {
    display: flex; align-items: center; gap: 10px; max-width: 900px; min-height: 38px; padding: 6px 8px;
    border-radius: var(--r-sm); cursor: pointer; transition: background-color var(--dur-1);
  }
  .drow:hover { background: color-mix(in srgb, var(--text) 6%, transparent); }
  .pdot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
  .dtitle { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dcat { display: inline-flex; align-items: center; gap: 5px; font-size: var(--fs-xs); color: var(--text-2); }
  .dcat i { width: 7px; height: 7px; border-radius: 50%; }
  .dproj { font-size: var(--fs-xs); font-weight: 600; }
  code { font-family: var(--mono); }
  .column {
    display: flex; flex-direction: column; min-height: 0;
    border-radius: var(--radius); padding: 10px;
    transition: border-color 0.1s, background 0.1s;
  }
  .column.drop { border-color: var(--accent); background: var(--accent-faint); }
  .column header { display: flex; justify-content: space-between; align-items: center; padding: 2px 4px 10px; }
  .column h2 { margin: 0; font-size: 13px; font-weight: 600; color: var(--text-muted); }
  .col-actions { display: flex; gap: 2px; }
  .mini { background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 15px; padding: 2px 6px; border-radius: 6px; }
  .mini:hover { color: var(--text); background: var(--surface-strong); }
  .cards { display: flex; flex-direction: column; gap: 8px; overflow: auto; flex: 1; min-height: 60px; padding: 2px; }
  .empty { color: var(--text-muted); font-size: 13px; text-align: center; margin: 16px 0; }
  .selbar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 14px;
    background: var(--glass-bg-strong); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); box-shadow: var(--glass-rim), var(--glass-shadow); border: 1px solid var(--accent); border-radius: var(--radius);
  }
  .selbar .sep { width: 1px; height: 20px; background: var(--border); }
  .selbar :global(.trigger) { font-size: 13px; padding: 5px 10px; }
  .selbar button {
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 5px 10px; cursor: pointer; font: inherit; font-size: 13px;
  }
  .selbar .danger { color: var(--error); border-color: var(--error); }
  .selbar .ghost { background: none; border-color: transparent; color: var(--text-muted); }
</style>
