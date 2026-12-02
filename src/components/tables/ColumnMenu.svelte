<script lang="ts">
  import { focusOnMount } from "../../lib/ui/focus";
  import Icon from "../Icon.svelte";
  import { portal } from "../../lib/ui/portal";
  import { CHOICE_COLORS, COLUMN_TYPES, type Column, type ColumnType } from "../../lib/tables/tables";

  // Settings of one column, under its header: name, type, choices (with
  // their colour and whether they end the follow-up), "is a follow-up" for
  // dates, sort, delete. A column from the source can't be deleted here.
  let { column, anchor, onsave, onretype, onsort, ondelete, onclose }: {
    column: Column;
    anchor: DOMRect;
    onsave: (c: Column) => void;
    /** Type changed: the cells are read again for the new type. */
    onretype: (c: Column) => void;
    onsort: (dir: "asc" | "desc") => void;
    ondelete: () => void;
    onclose: () => void;
  } = $props();

  let pop: HTMLDivElement | undefined = $state();
  // svelte-ignore state_referenced_locally
  let name = $state(column.name);
  let newChoice = $state("");
  const left = $derived(Math.max(8, Math.min(anchor.left, window.innerWidth - 300)));
  const top = $derived(Math.min(anchor.bottom + 4, window.innerHeight - 200));

  $effect(() => {
    const down = (e: PointerEvent) => { if (!pop?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  });
  function close() {
    if (name.trim() && name.trim() !== column.name) onsave({ ...column, name: name.trim() });
    onclose();
  }
  function setType(type: ColumnType) {
    if (type === column.type) return;
    onretype({ ...column, name: name.trim() || column.name, type, followup: type === "date" ? column.followup : false });
  }
  const setChoices = (choices: Column["choices"]) => onsave({ ...column, name: name.trim() || column.name, choices });
  function addChoice() {
    const v = newChoice.trim();
    if (!v || column.choices.some((c) => c.value.toLowerCase() === v.toLowerCase())) return;
    setChoices([...column.choices, { value: v, color: CHOICE_COLORS[column.choices.length % CHOICE_COLORS.length] }]);
    newChoice = "";
  }
  const nextColor = (c: string) => CHOICE_COLORS[(CHOICE_COLORS.indexOf(c) + 1) % CHOICE_COLORS.length];
  function moveChoice(i: number, d: -1 | 1) {
    const list = [...column.choices];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setChoices(list);
  }
</script>

<div class="pop glass-strong anim-drop scrolls" bind:this={pop} use:portal role="dialog" aria-label="Colonne {column.name}"
  style:left="{left}px" style:top="{top}px" style:max-height="{window.innerHeight - top - 12}px">
  <input class="name" bind:value={name} use:focusOnMount aria-label="Nom de la colonne"
    onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); close(); } }} />
  {#if column.sourceName}
    <p class="src"><Icon name="lock" size={12} /> Vient de la source (« {column.sourceName} ») : ses cellules se modifient dans le fichier.</p>
  {/if}

  <p class="h">Type</p>
  <div class="types">
    {#each COLUMN_TYPES as t (t.type)}
      <button type="button" class:on={t.type === column.type} aria-pressed={t.type === column.type} onclick={() => setType(t.type)}>
        <Icon name={t.icon} size={13} /> {t.label}
      </button>
    {/each}
  </div>

  {#if column.type === "choice"}
    <p class="h">Valeurs <small>· clic sur la pastille = couleur · « fin » = plus de relance</small></p>
    <ul class="choices">
      {#each column.choices as c, i (c.value)}
        <li>
          <button type="button" class="dot" style:background={c.color} title="Changer la couleur" aria-label="Couleur de {c.value}"
            onclick={() => setChoices(column.choices.map((x, j) => (j === i ? { ...x, color: nextColor(x.color) } : x)))}></button>
          <span class="cv">{c.value}</span>
          <button type="button" class="fin" class:on={c.closed} aria-pressed={!!c.closed} title="Étape finale (Signé, Perdu) : plus de relance"
            onclick={() => setChoices(column.choices.map((x, j) => (j === i ? { ...x, closed: !x.closed } : x)))}>fin</button>
          <button type="button" class="ic" aria-label="Monter" disabled={i === 0} onclick={() => moveChoice(i, -1)}><Icon name="arrow-up" size={12} /></button>
          <button type="button" class="ic" aria-label="Descendre" disabled={i === column.choices.length - 1} onclick={() => moveChoice(i, 1)}><Icon name="arrow-down" size={12} /></button>
          <button type="button" class="ic del" aria-label="Retirer {c.value}" onclick={() => setChoices(column.choices.filter((_, j) => j !== i))}><Icon name="x" size={12} /></button>
        </li>
      {/each}
    </ul>
    <div class="addc">
      <input bind:value={newChoice} placeholder="Nouvelle valeur" onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); addChoice(); } }} />
      <button type="button" class="ui-btn sm" onclick={addChoice} disabled={!newChoice.trim()}>Ajouter</button>
    </div>
  {/if}

  {#if column.type === "date"}
    <label class="follow">
      <input type="checkbox" checked={column.followup} onchange={(e) => onsave({ ...column, name: name.trim() || column.name, followup: e.currentTarget.checked })} />
      <span><b>C'est une date de relance</b><br />Le jour venu : rappel, et la ligne apparaît dans le bloc « Relances ».</span>
    </label>
  {/if}

  <div class="foot">
    <button type="button" class="ui-btn sm ghost" onclick={() => { onsort("asc"); close(); }}><Icon name="arrow-up" size={13} /> Trier A→Z</button>
    <button type="button" class="ui-btn sm ghost" onclick={() => { onsort("desc"); close(); }}><Icon name="arrow-down" size={13} /> Z→A</button>
    <span class="grow"></span>
    {#if !column.sourceName}
      <button type="button" class="ui-btn sm ghost danger" onclick={ondelete}><Icon name="trash-2" size={13} /> Supprimer</button>
    {/if}
  </div>
</div>

<style>
  .pop { position: fixed; z-index: var(--z-popover); width: 290px; padding: 10px; border-radius: 12px; display: flex; flex-direction: column; gap: 6px; overflow: auto; }
  input { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; outline: none; min-width: 0; }
  input:focus { border-color: var(--accent); }
  .name { font-weight: 600; }
  .src { margin: 0; display: flex; gap: 6px; font-size: var(--fs-2xs); color: var(--text-muted); line-height: 1.4; }
  .src :global(svg) { flex-shrink: 0; margin-top: 2px; }
  .h { margin: 6px 0 0; font-size: var(--fs-2xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); }
  .h small { text-transform: none; letter-spacing: 0; font-weight: 400; }
  .types { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }
  .types button, .choices button, .fin {
    display: flex; align-items: center; gap: 6px; padding: 5px 7px; border: 1px solid transparent; border-radius: 7px;
    background: none; color: var(--text-2); font: inherit; font-size: var(--fs-xs); text-align: left; cursor: pointer;
  }
  .types button:hover { background: var(--surface); color: var(--text); }
  .types button.on { background: var(--accent-soft); color: var(--text); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
  .choices { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .choices li { display: flex; align-items: center; gap: 4px; }
  .dot { width: 14px; height: 14px; padding: 0 !important; border-radius: 50% !important; flex-shrink: 0; }
  .cv { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-sm); }
  .fin { padding: 1px 6px !important; border: 1px solid var(--border) !important; font-size: var(--fs-2xs) !important; }
  .fin.on { color: var(--ok) !important; border-color: var(--ok) !important; }
  .ic { padding: 3px !important; }
  .ic:disabled { opacity: 0.3; }
  .del:hover { color: var(--error) !important; }
  .addc { display: flex; gap: 6px; }
  .addc input { flex: 1; }
  .follow { display: flex; gap: 8px; align-items: flex-start; padding: 8px; border-radius: 8px; background: var(--surface); font-size: var(--fs-xs); color: var(--text-2); line-height: 1.4; cursor: pointer; }
  .follow b { color: var(--text); }
  .follow input { margin-top: 2px; accent-color: var(--accent); }
  .foot { display: flex; align-items: center; gap: 2px; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--border); flex-wrap: wrap; }
  .grow { flex: 1; }
  .danger { color: var(--error); }
</style>
