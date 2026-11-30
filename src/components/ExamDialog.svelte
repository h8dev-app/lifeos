<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { portal } from "../lib/ui/portal";
  import type { ExamInput } from "../lib/db/binder";
  import { UNFILED, type BinderNote, type BinderSection, type Exam } from "../lib/projects/binder";
  import { today } from "../lib/dates";

  // Create or edit an exam: date, subject (a binder divider), course notes to revise.
  let { exam = null, sections, notes, onsave, ondelete, oncancel }: {
    exam?: Exam | null;
    sections: BinderSection[];
    notes: BinderNote[];
    onsave: (e: ExamInput) => void;
    ondelete?: () => void;
    oncancel: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const src = exam;
  let title = $state(src?.title ?? "");
  let day = $state(src?.day ?? today());
  let time = $state(src?.time ?? "");
  let section = $state(src?.sectionId ?? "");
  let details = $state(src?.details ?? "");
  let grade = $state(src?.grade ?? "");
  let linked = $state<string[]>(src ? [...src.noteIds] : []);
  let confirmDelete = $state(false);
  let input: HTMLInputElement;

  onMount(() => input.focus());

  // Notes grouped like the binder: the exam's subject first.
  const groups = $derived.by(() => {
    const list = [...sections.map((s) => ({ id: s.id, name: s.name, color: s.color })), { id: UNFILED, name: "Non classées", color: "#9a9ca3" }]
      .map((g) => ({ ...g, notes: notes.filter((n) => (g.id === UNFILED ? !n.sectionId || !sections.some((s) => s.id === n.sectionId) : n.sectionId === g.id)) }))
      .filter((g) => g.notes.length);
    return list.sort((a, b) => Number(b.id === section) - Number(a.id === section));
  });

  const toggle = (id: string) => (linked = linked.includes(id) ? linked.filter((x) => x !== id) : [...linked, id]);
  function toggleGroup(ids: string[]) {
    const all = ids.every((id) => linked.includes(id));
    linked = all ? linked.filter((id) => !ids.includes(id)) : [...new Set([...linked, ...ids])];
  }

  const valid = $derived(title.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(day));

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    onsave({
      title: title.trim(), day, time: time || null, sectionId: section || null,
      details: details.trim() || null, grade: grade.trim() || null, noteIds: linked,
    });
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); oncancel(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={oncancel} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="ex-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={submit}>
      <h2 id="ex-title">{src ? "Modifier l'examen" : "Nouvel examen"}</h2>
      <input class="name" bind:this={input} bind:value={title} placeholder="Ex. Partiel de CGE, Oral d'anglais…" aria-label="Examen" autocomplete="off" />

      <div class="row">
        <label class="field"><span class="label">Date</span><input type="date" bind:value={day} /></label>
        <label class="field narrow"><span class="label">Heure</span><input type="time" bind:value={time} /></label>
        <div class="field">
          <span class="label">Matière</span>
          <Select label="Matière" bind:value={section} options={[
            { value: "", label: "Aucune" },
            ...sections.map((s) => ({ value: s.id, label: s.name, color: s.color })),
          ]} />
        </div>
      </div>

      <span class="label">Cours à réviser <small>({linked.length} page{linked.length > 1 ? "s" : ""})</small></span>
      {#if groups.length === 0}
        <p class="hint">Aucune note de cours dans le classeur pour l'instant.</p>
      {:else}
        <div class="notes">
          {#each groups as g (g.id)}
            <div class="group">
              <label class="ghead">
                <input type="checkbox" checked={g.notes.every((n) => linked.includes(n.id))}
                  indeterminate={g.notes.some((n) => linked.includes(n.id)) && !g.notes.every((n) => linked.includes(n.id))}
                  onchange={() => toggleGroup(g.notes.map((n) => n.id))} />
                <i style:background={g.color}></i> {g.name}
              </label>
              {#each g.notes as n (n.id)}
                <label class="nline"><input type="checkbox" checked={linked.includes(n.id)} onchange={() => toggle(n.id)} /> {n.title}</label>
              {/each}
            </div>
          {/each}
        </div>
      {/if}

      <div class="row">
        <label class="field"><span class="label">Détails</span><textarea bind:value={details} rows="2" placeholder="Salle, durée, consignes…"></textarea></label>
        <label class="field narrow"><span class="label">Note obtenue</span><input bind:value={grade} placeholder="ex. 15/20" /></label>
      </div>

      <div class="actions">
        {#if src && ondelete}
          {#if confirmDelete}
            <button type="button" class="danger" onclick={ondelete}>Confirmer la suppression</button>
          {:else}
            <button type="button" class="ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        <span class="grow"></span>
        <button type="button" onclick={oncancel}>Annuler</button>
        <button type="submit" class="primary" disabled={!valid}>{src ? "Enregistrer" : "Ajouter"}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 10; background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(600px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 88vh; overflow: auto; }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 4px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0; }
  .label small { font-size: 12px; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  .field.narrow { flex: 0 0 130px; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 8px 11px; }
  .row { display: flex; gap: 10px; align-items: flex-end; }
  input:not([type="checkbox"]), textarea {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 11px;
    color: var(--text); font: inherit; outline: none; resize: vertical; color-scheme: inherit;
  }
  .name { font-size: 16px; }
  input:focus, textarea:focus { border-color: var(--accent); }
  input[type="checkbox"] { accent-color: var(--accent); }
  .notes { display: flex; flex-direction: column; gap: 8px; max-height: 240px; overflow: auto; padding: 8px; border: 1px solid var(--border); border-radius: 10px; }
  .group { display: flex; flex-direction: column; gap: 2px; }
  .ghead { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 13px; padding: 3px 4px; cursor: pointer; }
  .ghead i { width: 10px; height: 10px; border-radius: 3px; }
  .nline { display: flex; align-items: center; gap: 8px; padding: 3px 4px 3px 26px; font-size: 14px; cursor: pointer; border-radius: 6px; }
  .nline:hover { background: var(--surface); }
  .hint { margin: 0; color: var(--text-muted); font-size: 13px; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
  .grow { flex: 1; }
  button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px; }
  .primary { border-color: var(--accent); color: var(--accent); }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .ghost { background: none; border-color: transparent; color: var(--text-muted); }
  .ghost:hover { color: var(--error); }
  .danger { color: var(--error); border-color: var(--error); }
</style>
