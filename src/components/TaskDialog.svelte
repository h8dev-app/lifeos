<script lang="ts">
  import { portal } from "../lib/ui/portal";
  import Icon from "./Icon.svelte";
  import { onMount } from "svelte";
  import { app } from "../lib/app.svelte";
  import type { Task } from "../lib/db/tasks";
  import { PRIORITIES, STATUSES, type Priority, type TaskStatus } from "../lib/tasks/board";
  import Select from "./Select.svelte";
  import { parseTaskArgs } from "../lib/parsing/task";
  import { slugify } from "../lib/parsing/slash";
  import { addDays, formatDay, parseDateWord, today } from "../lib/dates";

  // Create or edit a task. `task` null = creation.
  export interface TaskForm {
    title: string;
    status: TaskStatus;
    priority: Priority;
    categoryId: string | null;
    newCategory: string;
    dueDate: string | null;
    projectId: string | null;
    milestoneId: string | null;
    /** Ctrl+Enter: create, then leave the dialog open for the next one. */
    again?: boolean;
  }

  let {
    task = null, defaultStatus = "todo", defaultCategoryId = null, defaultProjectId = null, defaultMilestoneId = null,
    onsave, ondelete, oncancel,
  }: {
    task?: Task | null;
    defaultStatus?: TaskStatus;
    defaultCategoryId?: string | null;
    defaultProjectId?: string | null;
    defaultMilestoneId?: string | null;
    onsave: (f: TaskForm) => void;
    ondelete?: () => void;
    oncancel: () => void;
  } = $props();

  const NEW = "__new__";
  // Initial values only: the dialog is created fresh each time.
  // svelte-ignore state_referenced_locally
  let title = $state(task?.title ?? "");
  // svelte-ignore state_referenced_locally
  let status = $state<TaskStatus>(task?.status ?? defaultStatus);
  // svelte-ignore state_referenced_locally
  let priority = $state<Priority>(task?.priority ?? 2);
  // svelte-ignore state_referenced_locally
  let category = $state<string>(task?.categoryId ?? defaultCategoryId ?? "");
  let newCategory = $state("");
  // svelte-ignore state_referenced_locally
  let project = $state<string>(task?.projectId ?? defaultProjectId ?? "");
  // svelte-ignore state_referenced_locally
  let milestone = $state<string>(task?.milestoneId ?? defaultMilestoneId ?? "");
  const projectMilestones = $derived(app.milestones.filter((m) => m.projectId === project && !m.doneAt));
  // A milestone belongs to one project: changing project clears it.
  $effect(() => { if (milestone && !projectMilestones.some((m) => m.id === milestone)) milestone = ""; });
  // svelte-ignore state_referenced_locally
  let dueDate = $state(task?.dueDate ?? "");
  let confirmDelete = $state(false);
  let input: HTMLInputElement;

  onMount(() => input.focus());

  // Title written like the command bar: "Rendre le dossier #Cours !haute @vendredi +stage".
  const hasTokens = $derived(/(^|\s)[#!@+]\S/.test(title));
  const parsed = $derived(hasTokens ? parseTaskArgs(title) : null);
  const parseError = $derived(parsed && "error" in parsed ? parsed.error : "");
  const tokens = $derived(parsed && !("error" in parsed) ? parsed : null);
  const tokenCategory = $derived(tokens?.category ? app.taskCategories.find((c) => c.name.toLowerCase() === tokens.category!.toLowerCase()) : undefined);
  const tokenProject = $derived(tokens?.project ? app.projects.find((p) => p.slug === slugify(tokens.project!) || slugify(p.name) === slugify(tokens.project!)) : undefined);

  // Due date in one click.
  const t0 = today();
  const DATE_CHIPS = [
    { label: "Aujourd'hui", day: t0 },
    { label: "Demain", day: addDays(t0, 1) },
    { label: "Vendredi", day: parseDateWord("vendredi") ?? addDays(t0, 3) },
    { label: "Lundi", day: parseDateWord("lundi") ?? addDays(t0, 7) },
  ];
  let pickDate = $state(false);
  // svelte-ignore state_referenced_locally
  let more = $state(!!task || !!defaultProjectId || defaultStatus !== "todo");

  const valid = $derived(
    !parseError && (tokens ? tokens.title : title).trim().length > 0 && (category !== NEW || newCategory.trim().length > 0),
  );
  // svelte-ignore state_referenced_locally
  const initialTitle = title;
  const dirty = $derived(title !== initialTitle);

  function form(again: boolean): TaskForm {
    const catId = tokenCategory?.id ?? (category === NEW || category === "" ? null : category);
    return {
      title: (tokens ? tokens.title : title).trim(), status, priority: tokens?.priority ?? priority,
      categoryId: tokens?.category ? tokenCategory?.id ?? null : catId,
      newCategory: tokens?.category && !tokenCategory ? tokens.category : category === NEW ? newCategory.trim() : "",
      dueDate: tokens?.dueDate ?? (dueDate || null),
      projectId: tokenProject?.id ?? (project || null),
      milestoneId: project && milestone && !tokenProject ? milestone : null,
      again,
    };
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    onsave(form(false));
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); oncancel(); }
    // Ctrl+Enter: create and start the next one.
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !task) {
      e.preventDefault();
      if (!valid) return;
      onsave(form(true));
      title = "";
      dueDate = "";
      queueMicrotask(() => input?.focus());
    }
  }

  /** A click beside the dialog closes it only when nothing was typed. */
  function backdropClick() {
    if (!dirty) oncancel();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={backdropClick} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="td-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={submit}>
      <h2 id="td-title">
        {task ? "Modifier la tâche" : "Nouvelle tâche"}
        <button type="button" class="ui-btn ghost icon" onclick={oncancel} aria-label="Fermer"><Icon name="x" size={16} /></button>
      </h2>

      <input class="name" bind:this={input} bind:value={title} aria-label="Titre" autocomplete="off"
        placeholder="Que faut-il faire ? (#catégorie !haute @vendredi +projet)" />
      {#if parseError}
        <p class="perr"><Icon name="circle-alert" size={13} /> {parseError}</p>
      {:else if tokens}
        <div class="parsed" aria-live="polite">
          <span class="ui-badge">« {tokens.title} »</span>
          {#if tokens.category}<span class="ui-badge accent">#{tokenCategory?.name ?? tokens.category}{tokenCategory ? "" : " (nouvelle)"}</span>{/if}
          {#if tokens.priority}<span class="ui-badge warn">priorité {PRIORITIES.find((p) => p.id === tokens.priority)?.label.toLowerCase()}</span>{/if}
          {#if tokens.dueDate}<span class="ui-badge accent">échéance {formatDay(tokens.dueDate)}</span>{/if}
          {#if tokens.project}<span class="ui-badge {tokenProject ? 'ok' : 'danger'}">+{tokenProject?.name ?? `${tokens.project} (projet introuvable)`}</span>{/if}
        </div>
      {/if}

      {#if !tokens?.dueDate}
        <span class="label">Échéance</span>
        <div class="dchips">
          {#each DATE_CHIPS as c (c.label)}
            <button type="button" class="ui-chip" aria-pressed={dueDate === c.day} onclick={() => { dueDate = dueDate === c.day ? "" : c.day; pickDate = false; }}>
              {c.label}{#if c.label === "Vendredi" || c.label === "Lundi"} <span class="n">{formatDay(c.day).replace(/^\S+ /, "")}</span>{/if}
            </button>
          {/each}
          {#if pickDate || (dueDate && !DATE_CHIPS.some((c) => c.day === dueDate))}
            <input type="date" class="dpick" bind:value={dueDate} aria-label="Date d'échéance" />
          {:else}
            <button type="button" class="ui-chip" onclick={() => (pickDate = true)}><Icon name="calendar" size={12} /> Choisir…</button>
          {/if}
          {#if dueDate}<button type="button" class="ui-chip" onclick={() => (dueDate = "")}>Aucune</button>{/if}
        </div>
      {/if}

      <div class="row">
        {#if !tokens?.priority}
          <div class="field">
            <span class="label">Priorité</span>
            <span class="ui-seg prio" role="radiogroup" aria-label="Priorité">
              {#each PRIORITIES as p (p.id)}
                <button type="button" role="radio" aria-checked={priority === p.id} onclick={() => (priority = p.id)}>
                  <span class="pdot" style:background={p.color}></span> {p.label}
                </button>
              {/each}
            </span>
          </div>
        {/if}
        {#if !tokens?.category}
          <div class="field">
            <span class="label">Catégorie</span>
            <Select label="Catégorie" bind:value={category} options={[
              { value: "", label: "Sans catégorie" },
              ...app.taskCategories.map((c) => ({ value: c.id, label: c.name, color: c.color })),
              { value: NEW, label: "+ Nouvelle catégorie…" },
            ]} />
          </div>
        {/if}
      </div>
      {#if category === NEW && !tokens?.category}
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={newCategory} placeholder="Nom (ex. Cours)" aria-label="Nouvelle catégorie" autofocus />
      {/if}

      {#if !more}
        <button type="button" class="more" onclick={() => (more = true)}><Icon name="plus" size={12} /> Statut, projet, jalon</button>
      {:else}
      <div class="field">
        <span class="label">Statut</span>
        <Select label="Statut" value={status} onchange={(v) => (status = v as TaskStatus)}
          options={STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
      </div>
      {#if app.projects.length}
        <div class="row">
          <div class="field">
            <span class="label">Projet</span>
            <Select label="Projet" bind:value={project} options={[
              { value: "", label: "Aucun projet" },
              ...app.projects.filter((p) => p.status !== "done" || p.id === project).map((p) => ({ value: p.id, label: p.name, color: p.color })),
            ]} />
          </div>
          {#if project && projectMilestones.length}
            <div class="field">
              <span class="label">Jalon</span>
              <Select label="Jalon" bind:value={milestone} options={[
                { value: "", label: "Aucun jalon" },
                ...projectMilestones.map((m) => ({ value: m.id, label: m.title })),
              ]} />
            </div>
          {/if}
        </div>
      {/if}
      {/if}

      <div class="actions">
        {#if !task}<span class="hints" title="Entrée : créer · Ctrl+Entrée : créer et en ajouter une autre"><span class="ui-kbd">Ctrl ↵</span> et une autre</span>{/if}
        {#if task && ondelete}
          {#if confirmDelete}
            <button type="button" class="danger" onclick={ondelete}>Confirmer la suppression</button>
          {:else}
            <button type="button" class="ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        <span class="grow"></span>
        <button type="button" class="ui-btn" onclick={oncancel}>Annuler</button>
        <button type="submit" class="ui-btn primary" disabled={!valid}>{task ? "Enregistrer" : "Créer"}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .pdot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; }
  .backdrop {
    position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop);
    display: flex; align-items: flex-start; justify-content: center; padding-top: 14vh;
  }
  .dialog {
    width: min(540px, calc(100% - 32px)); background: var(--glass-bg-strong); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); box-shadow: var(--glass-rim), var(--glass-shadow); border: 1px solid var(--border);
    border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow);
  }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 4px; font-size: 17px; font-weight: 600; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0 4px; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 9px 11px; }
  .row { display: flex; gap: 10px; }
  input {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 9px 11px; color: var(--text); font: inherit; outline: none; color-scheme: dark;
  }
  .name { font-size: 16px; }
  input:focus { border-color: var(--accent); }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
  .grow { flex: 1; }
  button {
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px;
  }
  .primary { border-color: var(--accent); color: var(--accent); }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .ghost { background: none; border-color: transparent; color: var(--text-muted); }
  .ghost:hover { color: var(--error); }
  .danger { color: var(--error); border-color: var(--error); }
  h2 { display: flex; align-items: center; justify-content: space-between; }
  .parsed, .dchips { display: flex; flex-wrap: wrap; gap: 6px; }
  .perr { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--error); font-size: var(--fs-xs); }
  .dpick { height: var(--h-sm); padding: 0 8px !important; font-size: var(--fs-xs) !important; }
  .ui-seg.prio { display: flex; }
  .ui-seg.prio button { flex: 1; justify-content: center; }
  .more {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; padding: 0;
    border: none; background: none; color: var(--text-2); font: var(--fs-xs) var(--font); cursor: pointer;
  }
  .more:hover { color: var(--text); }
  .hints { display: flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: var(--fs-xs); white-space: nowrap; }
</style>
