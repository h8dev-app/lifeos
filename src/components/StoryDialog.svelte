<script lang="ts">
  import { focusOnMount } from "../lib/ui/focus";
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { portal } from "../lib/ui/portal";
  import { ESTIMATES, formatHours } from "../lib/projects/schedule";
  import type { StoryInput } from "../lib/db/stories";
  import {
    dependents, STORY_PRIORITIES, STORY_STATUSES, storyCategories, wouldCreateCycle,
    type Story, type StoryPriority, type StoryStatus,
  } from "../lib/projects/backlog";

  // Create or edit a user story. `story` null = creation.
  let { story = null, all, defaultCategory = null, onsave, ondelete, ontask, oncancel }: {
    story?: Story | null;
    /** Category of a new story (the filter shown in the backlog). */
    defaultCategory?: string | null;
    /** Every story of the project (dependencies). */
    all: Story[];
    onsave: (s: StoryInput) => void;
    ondelete?: () => void;
    /** Create a task of the project from this story. */
    ontask?: () => void;
    oncancel: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const src = story;
  let title = $state(src?.title ?? "");
  let text = $state(src?.story ?? "");
  let criteria = $state(src?.criteria ?? "");
  let priority = $state<StoryPriority>(src?.priority ?? 2);
  let estimate = $state<number | null>(src?.estimateHours ?? null);
  let startDate = $state(src?.startDate ?? "");
  // Any number of hours, when no preset fits.
  let custom = $state(src?.estimateHours && !ESTIMATES.some((e) => e.hours === src.estimateHours) ? String(src.estimateHours) : "");
  let status = $state<StoryStatus>(src?.status ?? "todo");
  let deps = $state<string[]>(src ? [...src.dependsOn] : []);
  const NEW = "__new__";
  // svelte-ignore state_referenced_locally
  let category = $state(src?.category ?? defaultCategory ?? "");
  let newCategory = $state("");
  // svelte-ignore state_referenced_locally
  const categories = storyCategories(all);
  let confirmDelete = $state(false);
  let input: HTMLTextAreaElement;

  onMount(() => input.focus());

  const others = $derived(all.filter((s) => s.id !== src?.id));
  // A dependency that would loop back to this story cannot be chosen.
  const loops = (dep: string) => (src ? wouldCreateCycle(all, src.id, dep) : false);
  const waiting = $derived(src ? dependents(all, src.id) : []);
  const valid = $derived(title.trim().length > 0);

  function toggleDep(id: string) {
    deps = deps.includes(id) ? deps.filter((d) => d !== id) : [...deps, id];
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    onsave({
      title: title.trim(), story: text.trim() || null, criteria: criteria.trim() || null,
      priority, status, dependsOn: deps,
      estimateHours: custom.trim() ? Math.max(0.25, Number(custom.replace(",", "."))) || null : estimate,
      startDate: startDate || null,
      category: category === NEW ? newCategory.trim() || null : category || null,
    });
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); oncancel(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={oncancel} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="sd-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={submit}>
      <h2 id="sd-title">{src ? `User story #${src.number}` : "Nouvelle user story"}</h2>

      <textarea class="name" bind:this={input} bind:value={title} rows="2" aria-label="Titre"
        placeholder="Titre (ex. Connexion par e-mail, ou la story complète)"></textarea>
      <textarea bind:value={text} rows="2" aria-label="Récit"
        placeholder="En tant qu'utilisateur, je veux me connecter avec mon e-mail, afin de retrouver mes données."></textarea>

      <div class="field">
        <span class="label">Catégorie</span>
        <Select label="Catégorie" bind:value={category} options={[
          { value: "", label: "Sans catégorie" },
          ...categories.map((c) => ({ value: c, label: c })),
          { value: NEW, label: "+ Nouvelle catégorie…" },
        ]} />
      </div>
      {#if category === NEW}
        <input bind:value={newCategory} placeholder="Nom (ex. Dev, CDP, Design…)" aria-label="Nouvelle catégorie" use:focusOnMount />
      {/if}

      <span class="label">Priorité</span>
      <div class="seg" role="radiogroup" aria-label="Priorité">
        {#each STORY_PRIORITIES as p (p.id)}
          <button type="button" role="radio" aria-checked={priority === p.id} class:on={priority === p.id} onclick={() => (priority = p.id)}
            title={p.label}>
            <span class="pdot" style:background={p.color}></span> {p.short}
          </button>
        {/each}
      </div>

      <span class="label">Temps de travail estimé <small>(une journée = 7 h)</small></span>
      <div class="seg pts" role="radiogroup" aria-label="Temps estimé">
        {#each ESTIMATES as e (e.hours)}
          <button type="button" role="radio" aria-checked={!custom && estimate === e.hours} class:on={!custom && estimate === e.hours}
            title={e.label} onclick={() => { custom = ""; estimate = estimate === e.hours ? null : e.hours; }}>{e.short}</button>
        {/each}
      </div>
      <div class="row">
        <label class="field">
          <span class="label">Ou en heures</span>
          <input type="text" inputmode="decimal" bind:value={custom} placeholder={estimate ? formatHours(estimate) : "ex. 10"} />
        </label>
        <label class="field">
          <span class="label">Date <small>(vide : placée automatiquement)</small></span>
          <input type="date" bind:value={startDate} />
        </label>
        <div class="field narrow">
          <span class="label">Statut</span>
          <Select label="Statut" value={status} onchange={(v) => (status = v as StoryStatus)}
            options={STORY_STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
        </div>
      </div>

      <label class="field">
        <span class="label">Critères d'acceptation (un par ligne)</span>
        <textarea bind:value={criteria} rows="3" placeholder="Un e-mail invalide affiche une erreur&#10;Le mot de passe fait au moins 8 caractères"></textarea>
      </label>

      <span class="label">Dépend de <small>(à terminer avant celle-ci)</small></span>
      {#if others.length === 0}
        <p class="hint">Aucune autre story pour l'instant.</p>
      {:else}
        <ul class="deps">
          {#each others as o (o.id)}
            {@const blocked = loops(o.id) && !deps.includes(o.id)}
            <li class:off={blocked}>
              <label title={blocked ? `Impossible : #${o.number} dépend déjà (directement ou non) de celle-ci` : ""}>
                <input type="checkbox" checked={deps.includes(o.id)} disabled={blocked} onchange={() => toggleDep(o.id)} />
                <span class="num">#{o.number}</span>
                <span class="t">{o.title}</span>
                {#if o.status === "done"}<span class="done">terminée</span>{/if}
                {#if blocked}<Icon name="git-branch" size={13} />{/if}
              </label>
            </li>
          {/each}
        </ul>
      {/if}
      {#if waiting.length}
        <p class="hint">Attendue par : {waiting.map((w) => `#${w.number}`).join(", ")}</p>
      {/if}

      <div class="actions">
        {#if src && ondelete}
          {#if confirmDelete}
            <button type="button" class="danger" onclick={ondelete}>
              Confirmer{waiting.length ? ` (${waiting.length} story liée${waiting.length > 1 ? "s" : ""} perd${waiting.length > 1 ? "ent" : ""} ce lien)` : ""}
            </button>
          {:else}
            <button type="button" class="ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        {#if src && ontask}
          <button type="button" class="ghost" onclick={ontask} title="Ajoute une tâche « #{src.number} … » au projet"><Icon name="list-checks" size={14} /> En tâche</button>
        {/if}
        <span class="grow"></span>
        <button type="button" onclick={oncancel}>Annuler</button>
        <button type="submit" class="primary" disabled={!valid}>{src ? "Enregistrer" : "Ajouter"}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop {
    position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop);
    display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh;
  }
  .dialog { width: min(560px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 88vh; overflow: auto; }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 4px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0; }
  .label small { font-size: 12px; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  .field.narrow { flex: 0 0 150px; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 8px 11px; }
  .row { display: flex; gap: 10px; align-items: flex-end; }
  input:not([type="checkbox"]), textarea {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 9px 11px; color: var(--text); font: inherit; outline: none; resize: vertical;
  }
  .name { font-size: 16px; }
  input:focus, textarea:focus { border-color: var(--accent); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button {
    flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    border: none; border-radius: 0; background: transparent; color: var(--text-muted); padding: 7px 4px; font-size: 13px;
  }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .pts button { font-variant-numeric: tabular-nums; }
  .pdot { width: 8px; height: 8px; border-radius: 50%; }
  .deps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; max-height: 180px; overflow: auto; }
  .deps label { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 6px; cursor: pointer; }
  .deps label:hover { background: var(--surface); }
  .deps li.off label { opacity: 0.45; cursor: not-allowed; }
  .deps input { accent-color: var(--accent); }
  .num { font: 12px var(--mono); color: var(--text-muted); }
  .t { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .done { font-size: 11px; color: var(--ok); }
  .hint { margin: 0; color: var(--text-muted); font-size: 12px; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .grow { flex: 1; }
  button {
    display: inline-flex; align-items: center; gap: 6px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px;
  }
  .primary { border-color: var(--accent); color: var(--accent); }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .ghost { background: none; border-color: transparent; color: var(--text-muted); }
  .ghost:hover { color: var(--text); }
  .danger { color: var(--error); border-color: var(--error); }
</style>
