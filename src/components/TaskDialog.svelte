<script lang="ts">
  import { portal } from "../lib/ui/portal";
  import Icon from "./Icon.svelte";
  import { onMount } from "svelte";
  import { app } from "../lib/app.svelte";
  import type { Task } from "../lib/db/tasks";
  import { PRIORITIES, STATUSES, type Priority, type TaskStatus } from "../lib/tasks/board";
  import Select from "./Select.svelte";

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

  const valid = $derived(title.trim().length > 0 && (category !== NEW || newCategory.trim().length > 0));

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    onsave({
      title: title.trim(), status, priority,
      categoryId: category === NEW || category === "" ? null : category,
      newCategory: category === NEW ? newCategory.trim() : "",
      dueDate: dueDate || null,
      projectId: project || null,
      milestoneId: project && milestone ? milestone : null,
    });
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); oncancel(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={oncancel} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="td-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={submit}>
      <h2 id="td-title">{task ? "Modifier la tâche" : "Nouvelle tâche"}</h2>

      <input class="name" bind:this={input} bind:value={title} placeholder="Que faut-il faire ?" aria-label="Titre" autocomplete="off" />

      <span class="label">Priorité</span>
      <div class="seg" role="radiogroup" aria-label="Priorité">
        {#each PRIORITIES as p (p.id)}
          <button type="button" role="radio" aria-checked={priority === p.id} class:on={priority === p.id} onclick={() => (priority = p.id)}>
            <span class="pdot" style:background={p.color}></span> {p.label}
          </button>
        {/each}
      </div>

      <div class="row">
        <div class="field">
          <span class="label">Statut</span>
          <Select label="Statut" value={status} onchange={(v) => (status = v as TaskStatus)}
            options={STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
        </div>
        <label>
          <span class="label">Échéance</span>
          <input type="date" bind:value={dueDate} />
        </label>
      </div>

      <div class="field">
        <span class="label">Catégorie</span>
        <Select label="Catégorie" bind:value={category} options={[
          { value: "", label: "Sans catégorie" },
          ...app.taskCategories.map((c) => ({ value: c.id, label: c.name, color: c.color })),
          { value: NEW, label: "+ Nouvelle catégorie…" },
        ]} />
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
      {#if category === NEW}
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={newCategory} placeholder="Nom (ex. Cours)" aria-label="Nouvelle catégorie" autofocus />
      {/if}

      <div class="actions">
        {#if task && ondelete}
          {#if confirmDelete}
            <button type="button" class="danger" onclick={ondelete}>Confirmer la suppression</button>
          {:else}
            <button type="button" class="ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        <span class="grow"></span>
        <button type="button" onclick={oncancel}>Annuler</button>
        <button type="submit" class="primary" disabled={!valid}>{task ? "Enregistrer" : "Créer"}</button>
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
    width: min(480px, calc(100% - 32px)); background: var(--glass-bg-strong); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); box-shadow: var(--glass-rim), var(--glass-shadow); border: 1px solid var(--border);
    border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow);
  }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 4px; font-size: 17px; font-weight: 600; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0 4px; }
  label, .field { display: flex; flex-direction: column; flex: 1; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 9px 11px; }
  .row { display: flex; gap: 10px; }
  input {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 9px 11px; color: var(--text); font: inherit; outline: none; color-scheme: dark;
  }
  .name { font-size: 16px; }
  input:focus { border-color: var(--accent); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { flex: 1; border: none; border-radius: 0; background: transparent; color: var(--text-muted); padding: 7px; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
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
</style>
