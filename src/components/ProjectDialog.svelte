<script lang="ts">
  import { portal } from "../lib/ui/portal";
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import type { ProjectInput } from "../lib/db/projects";
  import {
    parseKeywords, parseRepo, PROJECT_COLORS, PROJECT_ICONS, PROJECT_STATUSES, type Project, type ProjectStatus,
  } from "../lib/projects/projects";
  import type { IconName } from "../lib/ui/iconNames";
  import {
    hasModule, MODULE_TYPE_IDS, MODULE_TYPES, moduleTitle, templateModules, TEMPLATES, type ModuleType, type ProjectModule,
  } from "../lib/projects/modules";

  // Create or edit a project. `project` null = creation.
  let { project = null, onsave, ondelete, oncancel }: {
    project?: Project | null;
    onsave: (p: ProjectInput) => void;
    ondelete?: () => void;
    oncancel: () => void;
  } = $props();

  // Initial values only: the dialog is created fresh each time.
  // svelte-ignore state_referenced_locally
  const src = project;
  let name = $state(src?.name ?? "");
  let icon = $state<IconName | null>(src?.icon ?? "heart");
  let color = $state(src?.color ?? PROJECT_COLORS[0]);
  let status = $state<ProjectStatus>(src?.status ?? "active");
  let dueDate = $state(src?.dueDate ?? "");
  let description = $state(src?.description ?? "");
  let folder = $state(src?.folder ?? "");
  let repo = $state(src?.repo ?? "");
  let keywords = $state(src?.keywords.join(", ") ?? "");
  // Creation starts from a template; then modules can be added, removed, renamed, ordered.
  let template = $state(src ? "" : "perso");
  let modules = $state<ProjectModule[]>(src ? src.modules.map((m) => ({ ...m })) : templateModules("perso"));

  function pickTemplate(id: string) {
    template = id;
    modules = templateModules(id);
    const t = TEMPLATES.find((x) => x.id === id);
    if (t && id !== "empty") icon = t.icon;
  }
  const missing = $derived(MODULE_TYPE_IDS.filter((t) => !hasModule(modules, t)));
  const addModule = (type: ModuleType) => (modules = [...modules, { type, title: null }]);
  const removeModule = (i: number) => (modules = modules.filter((_, j) => j !== i));
  function moveModule(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= modules.length) return;
    const next = [...modules];
    [next[i], next[j]] = [next[j], next[i]];
    modules = next;
  }
  let confirmDelete = $state(false);
  let input: HTMLInputElement;

  onMount(() => input.focus());

  const repoError = $derived(repo.trim() && !parseRepo(repo) ? "Dépôt : owner/nom ou lien github.com." : "");
  const valid = $derived(name.trim().length > 0 && !repoError);

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    onsave({
      name: name.trim(), icon, color, status,
      dueDate: dueDate || null,
      description: description.trim() || null,
      notesFolder: src?.notesFolder ?? null,
      folder: folder.trim() || null,
      repo: parseRepo(repo),
      keywords: parseKeywords(keywords || name),
      modules: modules.map((m) => ({ ...m, title: m.title?.trim() || null })),
    });
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); oncancel(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={oncancel} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="pd-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={submit}>
      <h2 id="pd-title">{project ? "Modifier le projet" : "Nouveau projet"}</h2>

      <div class="namerow">
        <span class="preview" style:background={color}>{#if icon}<Icon name={icon} size={18} />{/if}</span>
        <input class="name" bind:this={input} bind:value={name} placeholder="Nom du projet" aria-label="Nom" autocomplete="off" />
      </div>

      {#if !project}
        <span class="label">Type de projet</span>
        <div class="templates" role="radiogroup" aria-label="Type de projet">
          {#each TEMPLATES as t (t.id)}
            <button type="button" role="radio" aria-checked={template === t.id} class:on={template === t.id} onclick={() => pickTemplate(t.id)}>
              <Icon name={t.icon} size={16} />
              <span><strong>{t.label}</strong><small>{t.desc}</small></span>
            </button>
          {/each}
        </div>
      {/if}

      <span class="label">Modules de la fiche <small class="muted">(renomme-les, change l'ordre)</small></span>
      <ul class="modules">
        {#each modules as m, i (m.type)}
          <li>
            <Icon name={MODULE_TYPES[m.type].icon} size={15} />
            <input class="mtitle" value={m.title ?? ""} placeholder={MODULE_TYPES[m.type].label} maxlength="40"
              oninput={(e) => (modules[i] = { ...m, title: e.currentTarget.value })} aria-label="Nom du module {moduleTitle(m)}" />
            <button type="button" class="mini" disabled={i === 0} onclick={() => moveModule(i, -1)} aria-label="Monter"><Icon name="chevron-left" size={13} /></button>
            <button type="button" class="mini" disabled={i === modules.length - 1} onclick={() => moveModule(i, 1)} aria-label="Descendre"><Icon name="chevron-right" size={13} /></button>
            <button type="button" class="mini del" onclick={() => removeModule(i)} aria-label="Retirer {moduleTitle(m)}"><Icon name="x" size={13} /></button>
          </li>
        {:else}
          <li class="none">Aucun module : ajoute ceux dont tu as besoin.</li>
        {/each}
      </ul>
      {#if missing.length}
        <div class="add-mods">
          {#each missing as t (t)}
            <button type="button" class="chip" onclick={() => addModule(t)} title={MODULE_TYPES[t].desc}>
              <Icon name="plus" size={12} /> {MODULE_TYPES[t].label}
            </button>
          {/each}
        </div>
      {/if}

      <span class="label">Icône</span>
      <div class="icons" role="radiogroup" aria-label="Icône">
        {#each PROJECT_ICONS as ic (ic)}
          <button type="button" role="radio" aria-checked={icon === ic} class:on={icon === ic} onclick={() => (icon = ic)} title={ic}>
            <Icon name={ic} size={16} />
          </button>
        {/each}
      </div>

      <span class="label">Couleur</span>
      <div class="colors" role="radiogroup" aria-label="Couleur">
        {#each PROJECT_COLORS as c (c)}
          <button type="button" role="radio" aria-checked={color === c} aria-label={c} class:on={color === c}
            style:background={c} onclick={() => (color = c)}></button>
        {/each}
      </div>

      <div class="row">
        <div class="field">
          <span class="label">Statut</span>
          <Select label="Statut" value={status} onchange={(v) => (status = v as ProjectStatus)}
            options={PROJECT_STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
        </div>
        <label class="field">
          <span class="label">Échéance</span>
          <input type="date" bind:value={dueDate} />
        </label>
      </div>

      <label class="field">
        <span class="label">Description</span>
        <textarea bind:value={description} rows="2" placeholder="Optionnel"></textarea>
      </label>

      {#if hasModule(modules, "claude")}
        <label class="field">
          <span class="label">Dossier du projet (ouvert dans Claude)</span>
          <input bind:value={folder} placeholder="~/projets/mon-projet" spellcheck="false" />
        </label>
      {/if}
      {#if hasModule(modules, "github")}
        <label class="field">
          <span class="label">Dépôt GitHub</span>
          <input bind:value={repo} placeholder="owner/nom ou https://github.com/…" spellcheck="false" />
        </label>
        {#if repoError}<p class="err">{repoError}</p>{/if}
      {/if}
      {#if hasModule(modules, "time")}
        <label class="field">
          <span class="label">Mots-clés du temps passé (séparés par des virgules)</span>
          <input bind:value={keywords} placeholder={name ? name.toLowerCase() : "lifeos, tauri"} spellcheck="false" />
        </label>
        <p class="hint">Une fenêtre (ActivityWatch) dont le titre ou l'appli contient un mot-clé compte pour ce projet.</p>
      {/if}

      <div class="actions">
        {#if project && ondelete}
          {#if confirmDelete}
            <button type="button" class="danger" onclick={ondelete}>Confirmer la suppression</button>
          {:else}
            <button type="button" class="ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        <span class="grow"></span>
        <button type="button" onclick={oncancel}>Annuler</button>
        <button type="submit" class="primary" disabled={!valid}>{project ? "Enregistrer" : "Créer"}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop {
    position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop);
    display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh;
  }
  .dialog {
    width: min(580px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px;
    max-height: 88vh; overflow: auto;
  }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 6px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0 4px; }
  .field { display: flex; flex-direction: column; flex: 1; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 9px 11px; }
  .row { display: flex; gap: 10px; align-items: flex-end; }
  .namerow { display: flex; gap: 10px; align-items: center; }
  .preview {
    display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: 10px; color: #fff;
  }
  input:not([type="checkbox"]), textarea {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 9px 11px; color: var(--text); font: inherit; outline: none; color-scheme: inherit; resize: vertical;
  }
  .name { flex: 1; font-size: 16px; }
  input:focus, textarea:focus { border-color: var(--accent); }
  .icons { display: flex; flex-wrap: wrap; gap: 4px; }
  .icons button {
    display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border-radius: 8px;
    background: var(--surface); border: 1px solid transparent; color: var(--text-muted);
  }
  .icons button.on { border-color: var(--accent); color: var(--accent); }
  .colors { display: flex; gap: 8px; }
  .colors button { width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 2px solid transparent; }
  .colors button.on { border-color: var(--text); box-shadow: 0 0 0 2px var(--popup) inset; }
  .muted { color: var(--text-muted); font-weight: normal; }
  .templates { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 6px; }
  .templates button {
    display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; text-align: left; border-radius: 10px;
  }
  .templates button.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .templates span { display: flex; flex-direction: column; gap: 2px; }
  .templates small { color: var(--text-muted); font-size: 11px; line-height: 1.3; }
  .modules { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .modules li { display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 10px; border-radius: 8px; background: var(--surface); }
  .modules li.none { color: var(--text-muted); font-size: 13px; padding: 8px 10px; }
  .modules .mtitle { flex: 1; min-width: 0; padding: 5px 8px; font-size: 14px; background: transparent; border-color: transparent; }
  .modules .mtitle::placeholder { color: var(--text); }
  .modules .mtitle:focus { border-color: var(--accent); background: var(--surface); }
  .mini { display: grid; place-items: center; padding: 4px; background: none; border-color: transparent; color: var(--text-muted); }
  .mini :global(svg) { transform: rotate(90deg); }
  .mini.del :global(svg) { transform: none; }
  .mini.del:hover { color: var(--error); }
  .mini:disabled { opacity: 0.3; cursor: default; }
  .add-mods { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 3px 10px; border-radius: 999px; border-style: dashed; font-size: 12px; color: var(--text-muted); display: inline-flex; align-items: center; gap: 4px; }
  .chip:hover { color: var(--text); border-color: var(--accent); }
  .hint { margin: 0; color: var(--text-muted); font-size: 12px; }
  .err { margin: 0; color: var(--error); font-size: 13px; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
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
