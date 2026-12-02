<script lang="ts">
  import Icon from "../Icon.svelte";
  import Select from "../Select.svelte";
  import { guard, say } from "../../lib/app.svelte";
  import { portal } from "../../lib/ui/portal";
  import { createTable } from "../../lib/db/tables";
  import { pickKeyColumn, inferColumns, COLUMN_TYPES, TEMPLATES, formatCell, normalizeCell, type ColumnType, type Grid, type Template } from "../../lib/tables/tables";
  import { trackingColumns } from "../../lib/tables/sources";
  import { bookGrids } from "../../lib/tables/sources";
  import { createFromGrid, pickSpreadsheet, readSource } from "../../lib/tables/sync";
  import type { IconName } from "../../lib/ui/iconNames";

  // New table: from a model (Clients & prospects, empty), from a file
  // (CSV, Excel, LibreOffice: copied once or kept linked), or linked to a
  // Google Sheets. An import shows its first rows and the type found for
  // each column (changeable) before anything is created.
  let { onclose, oncreated }: { onclose: () => void; oncreated: (id: string) => void } = $props();

  type Origin = { kind: "file"; path: string; file: string } | { kind: "gsheet"; link: string };
  let step = $state<"choose" | "preview">("choose");
  let link = $state("");
  let busy = $state(false);
  let error = $state("");

  let origin = $state<Origin | null>(null);
  let sheets = $state<{ name: string; grid: Grid }[]>([]);
  let sheetIndex = $state(0);
  let name = $state("");
  let types = $state<ColumnType[]>([]);
  let keyIndex = $state(0);
  let linked = $state(true);
  let tracking = $state(true);

  const grid = $derived(sheets[sheetIndex]?.grid ?? { headers: [], rows: [] });
  const toAdd = $derived(tracking ? trackingColumns(grid.headers.map((h, i) => ({ name: h, type: types[i] ?? "text" }))) : []);

  function useGrid(i: number) {
    sheetIndex = i;
    const g = sheets[i].grid;
    const cols = inferColumns(g);
    types = cols.map((c) => c.type);
    keyIndex = pickKeyColumn(g, types);
    // A list of people or companies: suggest the follow-up columns.
    tracking = types.some((t) => t === "email" || t === "phone");
  }

  async function fromTemplate(t: Template) {
    busy = true;
    const r = await guard(() => createTable(t.name, t.icon, t.columns, { board: t.board }));
    busy = false;
    if (r) {
      say(`« ${t.name} » créé.`, "ok");
      oncreated(r.id);
    }
  }

  async function fromFile() {
    error = "";
    busy = true;
    try {
      const picked = await pickSpreadsheet();
      if (!picked) return;
      sheets = bookGrids(picked.book);
      if (!sheets.length) throw new Error("Ce fichier est vide.");
      origin = { kind: "file", path: picked.path, file: picked.name };
      name = picked.name.replace(/\.[^.]+$/, "");
      linked = false;
      useGrid(0);
      step = "preview";
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }

  async function fromLink() {
    error = "";
    busy = true;
    try {
      sheets = await readSource({ kind: "gsheet", ref: link.trim() });
      if (!sheets.length || !sheets[0].grid.headers.length) throw new Error("Cette feuille est vide.");
      origin = { kind: "gsheet", link: link.trim() };
      name = "Google Sheets";
      linked = true;
      useGrid(0);
      step = "preview";
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }

  async function create() {
    if (!origin) return;
    busy = true;
    const o = origin;
    const isBook = o.kind === "file" && !/\.(csv|tsv|txt)$/i.test(o.path);
    const icon: IconName = o.kind === "gsheet" ? "sheet" : "file-spreadsheet";
    const id = await guard(() => createFromGrid({
      name: name.trim() || "Tableau", icon, grid, types, keyIndex, tracking,
      source: o.kind === "gsheet" ? { kind: "gsheet", ref: o.link, sheet: null }
        : linked ? { kind: isBook ? "xlsx" : "csv", ref: o.path, sheet: isBook ? sheets[sheetIndex].name : null } : null,
    }));
    busy = false;
    if (id) {
      say(`${grid.rows.length} ligne${grid.rows.length > 1 ? "s" : ""} importée${grid.rows.length > 1 ? "s" : ""}.`, "ok");
      oncreated(id);
    }
  }

  const typeOptions = COLUMN_TYPES.map((t) => ({ value: t.type, label: t.label }));
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong scrolls" class:wide={step === "preview"} role="dialog" aria-modal="true" aria-labelledby="nt-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    {#if step === "choose"}
      <h2 id="nt-title">Nouveau tableau</h2>
      <div class="models">
        {#each TEMPLATES as t (t.id)}
          <button type="button" class="model" disabled={busy} onclick={() => fromTemplate(t)}>
            <span class="mi"><Icon name={t.icon} size={18} /></span>
            <span class="mt"><b>{t.name}</b><small>{t.desc}</small></span>
          </button>
        {/each}
        <button type="button" class="model" disabled={busy} onclick={fromFile}>
          <span class="mi"><Icon name="file-spreadsheet" size={18} /></span>
          <span class="mt"><b>Importer un fichier</b><small>CSV, Excel (.xlsx, .xls) ou LibreOffice (.ods) : copié, ou relié pour suivre ses changements.</small></span>
        </button>
      </div>
      <div class="gs">
        <p class="gl"><Icon name="sheet" size={15} /> <b>Relier un Google Sheets</b></p>
        <div class="gsrow">
          <input bind:value={link} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Lien Google Sheets"
            onkeydown={(e) => { if (e.key === "Enter" && link.trim()) fromLink(); }} />
          <button type="button" class="ui-btn primary" disabled={!link.trim() || busy} onclick={fromLink}>Lire</button>
        </div>
        <p class="hint">
          Dans Google Sheets : <b>Partager</b> → « Tous les utilisateurs disposant du lien » (lecteur), puis colle le lien ici.
          LifeOS lit la feuille chez Google maintenant, puis à chaque actualisation. Il ne l'écrit jamais : tes étapes, relances et notes restent dans LifeOS.
        </p>
      </div>
      {#if error}<p class="err">{error}</p>{/if}
      <div class="actions"><span class="grow"></span><button type="button" class="ui-btn" onclick={onclose}>Annuler</button></div>
    {:else}
      <h2 id="nt-title">{origin?.kind === "gsheet" ? "Google Sheets" : origin?.kind === "file" ? origin.file : ""}</h2>
      <div class="opts">
        <label class="f"><span>Nom du tableau</span><input bind:value={name} /></label>
        {#if sheets.length > 1}
          <div class="f"><span>Feuille</span>
            <Select label="Feuille" value={String(sheetIndex)} options={sheets.map((s, i) => ({ value: String(i), label: s.name }))} onchange={(v) => useGrid(Number(v))} />
          </div>
        {/if}
      </div>
      {#if origin?.kind === "file"}
        <div class="ui-seg mode" role="radiogroup" aria-label="Import">
          <button type="button" role="radio" aria-checked={!linked} onclick={() => (linked = false)}>Copier une fois</button>
          <button type="button" role="radio" aria-checked={linked} onclick={() => (linked = true)}>Rester relié au fichier</button>
        </div>
        <p class="hint">{linked
          ? "Les colonnes du fichier se mettent à jour à chaque ouverture (lecture seule ici) ; les colonnes ajoutées dans LifeOS restent."
          : "Tout est copié dans LifeOS et modifiable ; le fichier n'est plus lu ensuite."}</p>
      {/if}

      <p class="count">{grid.rows.length} ligne{grid.rows.length > 1 ? "s" : ""} · {grid.headers.length} colonne{grid.headers.length > 1 ? "s" : ""} — vérifie le type de chaque colonne :</p>
      <div class="preview scrolls">
        <table>
          <thead>
            <tr>{#each grid.headers as h, i (i)}<th><span class="hn">{h}</span>
              <Select label="Type de {h}" value={types[i]} options={typeOptions} onchange={(v) => (types[i] = v as ColumnType)} /></th>{/each}</tr>
          </thead>
          <tbody>
            {#each grid.rows.slice(0, 5) as r, ri (ri)}
              <tr>{#each grid.headers as _, i (i)}<td>{formatCell(types[i], normalizeCell(types[i], r[i] ?? ""))}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>

      {#if linked || origin?.kind === "gsheet"}
        <div class="f key"><span>Chaque ligne est reconnue par</span>
          <Select label="Colonne clé" value={String(keyIndex)} options={grid.headers.map((h, i) => ({ value: String(i), label: h }))} onchange={(v) => (keyIndex = Number(v))} />
          <small>Une valeur unique par ligne (e-mail, nom de l'entreprise) : c'est elle qui relie tes notes à la bonne ligne quand la source change.</small>
        </div>
      {/if}
      <label class="track">
        <input type="checkbox" bind:checked={tracking} />
        <span><b>Suivi client</b> : ajouter {toAdd.length ? toAdd.map((c) => c.name).join(", ") : "les colonnes de suivi"} (gardées dans LifeOS)
          {#if tracking && !toAdd.length}<small>— déjà présentes dans le fichier</small>{/if}</span>
      </label>
      <div class="actions">
        <button type="button" class="ui-btn ghost" onclick={() => (step = "choose")}><Icon name="chevron-left" size={14} /> Retour</button>
        <span class="grow"></span>
        <button type="button" class="ui-btn" onclick={onclose}>Annuler</button>
        <button type="button" class="ui-btn primary" disabled={busy || !grid.headers.length} onclick={create}>Créer le tableau</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(560px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 88vh; overflow: auto; display: flex; flex-direction: column; gap: 10px; }
  .dialog.wide { width: min(900px, calc(100% - 32px)); }
  h2 { margin: 0; font-size: var(--fs-lg); }
  .models { display: flex; flex-direction: column; gap: 6px; }
  .model {
    display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: var(--r-md); border: 1px solid var(--border);
    background: var(--surface); color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  .model:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-faint); }
  .mi { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); flex-shrink: 0; }
  .mt { display: flex; flex-direction: column; gap: 2px; }
  .mt small { color: var(--text-muted); font-size: var(--fs-xs); line-height: 1.4; }
  .gs { padding: 12px; border-radius: var(--r-md); border: 1px dashed var(--border); display: flex; flex-direction: column; gap: 8px; }
  .gl { margin: 0; display: flex; align-items: center; gap: 7px; }
  .gsrow { display: flex; gap: 6px; }
  input:not([type="checkbox"]) {
    flex: 1; min-width: 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface);
    color: var(--text); font: inherit; outline: none;
  }
  input:focus { border-color: var(--accent); }
  .hint { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .hint b { color: var(--text-2); }
  .err { margin: 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--error); color: var(--text); font-size: var(--fs-sm); }
  .opts { display: flex; gap: 12px; }
  .f { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0; }
  .f > span { font-size: var(--fs-xs); color: var(--text-muted); }
  .f small { font-size: var(--fs-2xs); color: var(--text-muted); line-height: 1.4; }
  .mode { align-self: flex-start; }
  .count { margin: 4px 0 0; font-size: var(--fs-sm); color: var(--text-2); }
  .preview { overflow: auto; max-height: 300px; border-radius: var(--r-md); border: 1px solid var(--border); }
  table { border-collapse: collapse; font-size: var(--fs-xs); min-width: 100%; }
  th, td { padding: 6px 8px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  th { position: sticky; top: 0; background: var(--surface-strong); vertical-align: top; z-index: 1; }
  .hn { display: block; font-weight: 600; margin-bottom: 4px; }
  th :global(.trigger) { padding: 3px 7px; font-size: var(--fs-2xs); min-width: 110px; }
  .key { max-width: 420px; }
  .track { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); color: var(--text-2); cursor: pointer; }
  .track b { color: var(--text); }
  .track input { margin-top: 3px; accent-color: var(--accent); }
  .track small { color: var(--text-muted); }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .grow { flex: 1; }
</style>
