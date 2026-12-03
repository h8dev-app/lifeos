<script lang="ts">
  import { listAllLinks } from "../lib/db/links";
  import { listTasksForLinks } from "../lib/db/tasks";
  import LinksBox from "../components/links/LinksBox.svelte";
  import { focusOnMount } from "../lib/ui/focus";
  import { onMount } from "svelte";
  import Icon from "../components/Icon.svelte";
  import TableGrid from "../components/tables/TableGrid.svelte";
  import TableBoard from "../components/tables/TableBoard.svelte";
  import RowDialog from "../components/tables/RowDialog.svelte";
  import NewTableDialog from "../components/tables/NewTableDialog.svelte";
  import { app, done, guard, say } from "../lib/app.svelte";
  import {
    addColumn, addRow, deleteColumn, deleteRow, deleteTable, detachTable, listColumns, listRows, listTables, restoreColumn,
    restoreRow, restoreTable, setCell, updateColumn, updateTable,
  } from "../lib/db/tables";
  import { normalizeCell, filterRows, sortRows, CHOICE_COLORS, type Column, type DataTable, type Row } from "../lib/tables/tables";
  import { exportCsv, refreshTable } from "../lib/tables/sync";
  import { clock } from "../lib/now.svelte";

  // "Tableaux": our own spreadsheets (clients & prospects first). The list
  // on the left; the chosen table as a grid or as steps; a linked table
  // (file, Google Sheets) is read again when opened.
  let tables = $state<DataTable[]>([]);
  let columns = $state<Column[]>([]);
  let rows = $state<Row[]>([]);
  let loaded = $state(false);
  let currentId = $state<string | null>(null);
  let query = $state("");
  let sort = $state<{ colId: string; dir: "asc" | "desc" } | null>(null);
  let openRowId = $state<string | null>(null);
  let creating = $state(false);
  let refreshing = $state(false);
  let renaming = $state(false);
  let newName = $state("");
  let menu = $state(false);

  const table = $derived(tables.find((t) => t.id === currentId) ?? null);
  const cols = $derived(columns.filter((c) => c.tableId === currentId));
  const shown = $derived.by(() => {
    let list = filterRows(rows, cols, query);
    const sc = sort ? cols.find((c) => c.id === sort!.colId) : null;
    if (sc) list = sortRows(list, sc, sort!.dir);
    // Rows gone from the source go last.
    return [...list.filter((r) => !r.missing), ...list.filter((r) => r.missing)];
  });
  const boardCol = $derived(table?.boardColumn ? cols.find((c) => c.id === table.boardColumn && c.type === "choice") ?? null : cols.find((c) => c.type === "choice") ?? null);
  const openRow = $derived(rows.find((r) => r.id === openRowId) ?? null);
  const missingCount = $derived(rows.filter((r) => r.missing).length);

  // Open tasks linked to each row (board cards).
  let taskCounts = $state<Record<string, number>>({});
  $effect(() => {
    void app.linksVersion;
    void app.tasks;
    void currentId;
    guard(() => Promise.all([listAllLinks(), listTasksForLinks()])).then((r) => {
      if (!r) return;
      const open = new Set(r[1].filter((t) => !t.done).map((t) => t.id));
      const counts: Record<string, number> = {};
      for (const { a, b } of r[0]) {
        const [row, task] = a.kind === "row" && b.kind === "task" ? [a, b] : b.kind === "row" && a.kind === "task" ? [b, a] : [null, null];
        if (row && task && open.has(task.id)) counts[row.id] = (counts[row.id] ?? 0) + 1;
      }
      taskCounts = counts;
    });
  });

  async function loadMeta() {
    const r = await guard(() => Promise.all([listTables(), listColumns()]));
    if (r) [tables, columns] = r;
    loaded = true;
    if (!tables.some((t) => t.id === currentId)) currentId = tables[0]?.id ?? null;
  }
  async function loadRows() {
    const id = currentId;
    if (!id) { rows = []; return; }
    const r = await guard(() => listRows(id));
    if (r && id === currentId) rows = r;
  }

  onMount(() => { void loadMeta(); });

  // Open a table (and a row) asked from elsewhere (follow-ups, goals).
  $effect(() => {
    const ask = app.openTable;
    if (!ask || !loaded) return;
    app.openTable = null;
    currentId = ask.tableId;
    openRowId = ask.rowId ?? null;
  });

  // Change of table: its rows; a linked one is read again (at most every 2 min).
  let lastSync = new Map<string, number>();
  $effect(() => {
    const id = currentId;
    void app.tablesVersion;
    query = "";
    sort = null;
    renaming = false;
    menu = false;
    void loadRows().then(() => {
      const t = tables.find((x) => x.id === id);
      if (t?.source && Date.now() - (lastSync.get(t.id) ?? 0) > 120_000) void refresh(false);
    });
  });

  async function refresh(manual = true) {
    const t = table;
    if (!t?.source || refreshing) return;
    refreshing = true;
    lastSync.set(t.id, Date.now());
    try {
      const r = await refreshTable(t, columns);
      await loadMeta();
      await loadRows();
      const parts = [r.added && `${r.added} nouvelle${r.added > 1 ? "s" : ""}`, r.updated && `${r.updated} modifiée${r.updated > 1 ? "s" : ""}`,
        r.missing && `${r.missing} absente${r.missing > 1 ? "s" : ""} de la source`, r.newColumns && `${r.newColumns} colonne${r.newColumns > 1 ? "s" : ""} en plus`].filter(Boolean);
      if (manual || parts.length) say(parts.length ? `Actualisé : ${parts.join(", ")}.` : "Déjà à jour.", "ok");
    } catch (e) {
      say(`Actualisation impossible : ${e instanceof Error ? e.message : e}`, "error");
    } finally {
      refreshing = false;
    }
  }

  // ------------------------------------------------------------ cells and rows
  function patchRow(id: string, colId: string, value: string) {
    rows = rows.map((r) => (r.id === id ? { ...r, cells: { ...r.cells, [colId]: value } } : r));
  }
  async function set(row: Row, column: Column, raw: string) {
    patchRow(row.id, column.id, normalizeCell(column.type, raw));
    await guard(() => setCell(row.id, column, raw));
    app.tablesVersion++;
  }
  async function newRow(cells: Record<string, string> = {}): Promise<string | null> {
    const id = currentId;
    if (!id) return null;
    const rowId = await guard(() => addRow(id, cells));
    await loadRows();
    return rowId ?? null;
  }
  async function removeRow(id: string) {
    if (!(await done(() => deleteRow(id)))) return;
    rows = rows.filter((r) => r.id !== id);
    if (openRowId === id) openRowId = null;
    app.tablesVersion++;
    say("Ligne supprimée.", "ok", { label: "Annuler", run: () => guard(async () => { await restoreRow(id); await loadRows(); app.tablesVersion++; }) });
  }

  // ------------------------------------------------------------ columns
  async function saveColumn(c: Column) {
    columns = columns.map((x) => (x.id === c.id ? c : x));
    await guard(() => updateColumn(c));
  }
  /** New type: each cell read again for it (a choice gets the values met). */
  async function retype(c: Column) {
    let next = c;
    if (c.type === "choice" && !c.choices.length) {
      const values = [...new Set(rows.map((r) => (r.cells[c.id] ?? "").trim()).filter(Boolean))].slice(0, 30);
      next = { ...c, choices: values.map((value, i) => ({ value, color: CHOICE_COLORS[i % CHOICE_COLORS.length] })) };
    }
    await saveColumn(next);
    for (const r of rows) {
      const v = r.cells[c.id] ?? "";
      const n = normalizeCell(c.type, v);
      if (v && n !== v) await guard(() => setCell(r.id, next, v));
    }
    await loadRows();
  }
  async function newColumn(): Promise<string | null> {
    const id = currentId;
    if (!id) return null;
    const colId = await guard(() => addColumn(id, { name: "Nouvelle colonne", type: "text" }));
    await loadMeta();
    return colId ?? null;
  }
  async function removeColumn(c: Column) {
    if (!(await done(() => deleteColumn(c.id)))) return;
    columns = columns.filter((x) => x.id !== c.id);
    say(`Colonne « ${c.name} » supprimée.`, "ok", { label: "Annuler", run: () => guard(async () => { await restoreColumn(c.id); await loadMeta(); }) });
  }

  // ------------------------------------------------------------ table
  async function rename() {
    const t = table;
    renaming = false;
    if (!t || !newName.trim() || newName.trim() === t.name) return;
    await guard(() => updateTable(t.id, { name: newName }));
    await loadMeta();
  }
  async function setView(view: "grid" | "board") {
    const t = table;
    if (!t) return;
    tables = tables.map((x) => (x.id === t.id ? { ...x, view } : x));
    await guard(() => updateTable(t.id, { view }));
  }
  async function setBoard(colId: string) {
    const t = table;
    if (!t) return;
    tables = tables.map((x) => (x.id === t.id ? { ...x, boardColumn: colId } : x));
    await guard(() => updateTable(t.id, { boardColumn: colId }));
  }
  async function remove() {
    const t = table;
    menu = false;
    if (!t || !(await done(() => deleteTable(t.id)))) return;
    await loadMeta();
    app.tablesVersion++;
    say(`« ${t.name} » supprimé.`, "ok", { label: "Annuler", run: () => guard(async () => { await restoreTable(t.id); currentId = t.id; await loadMeta(); app.tablesVersion++; }) });
  }
  async function detach() {
    const t = table;
    menu = false;
    if (!t || !(await done(() => detachTable(t.id)))) return;
    await loadMeta();
    await loadRows();
    say("Le tableau ne suit plus sa source : tout est modifiable ici.", "ok");
  }
  async function exportIt() {
    const t = table;
    menu = false;
    if (!t) return;
    const path = await guard(() => exportCsv(t.name, cols, shown));
    if (path) say(`Exporté : ${path}`, "ok");
  }

  const ago = (iso: string | null) => {
    if (!iso) return "jamais";
    const min = Math.round((clock.now.getTime() - new Date(iso).getTime()) / 60000);
    return min < 1 ? "à l'instant" : min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.round(min / 60)} h` : new Date(iso).toLocaleDateString("fr-FR");
  };
  const sourceLabel = (t: DataTable) =>
    t.source?.kind === "gsheet" ? "Google Sheets" : t.source ? t.source.ref.split("/").pop() + (t.source.sheet ? ` · ${t.source.sheet}` : "") : "";
</script>

<div class="tables">
  <aside class="glass scrolls">
    <button type="button" class="ui-btn primary newt" onclick={() => (creating = true)}><Icon name="plus" size={15} /> Nouveau tableau</button>
    {#if tables.length}
      <ul>
        {#each tables as t (t.id)}
          <li>
            <button type="button" class:on={t.id === currentId} onclick={() => (currentId = t.id)}>
              <Icon name={t.icon} size={16} />
              <span class="tn"><b>{t.name}</b>{#if t.source}<small><Icon name={t.source.kind === "gsheet" ? "sheet" : "file-spreadsheet"} size={11} /> {sourceLabel(t)}</small>{/if}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="hint">Un tableau à ta façon : colonnes typées (montant, date, étape…), vue en étapes, relances qui te préviennent le jour venu.</p>
  </aside>

  <section class="main glass">
    {#if !loaded}
      <p class="muted">…</p>
    {:else if !table}
      <div class="ui-empty big">
        <b>Aucun tableau</b>
        Suis tes clients et prospects, tes candidatures, tes fournisseurs… ou relie une feuille Excel ou Google Sheets.
        <button type="button" class="ui-btn primary" onclick={() => (creating = true)}><Icon name="plus" size={14} /> Créer un tableau</button>
      </div>
    {:else}
      <header>
        <Icon name={table.icon} size={20} />
        {#if renaming}
          <input class="rename" bind:value={newName} use:focusOnMount onblur={rename}
            onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); renaming = false; } }} />
        {:else}
          <h2>{table.name}</h2>
          <button type="button" class="ui-btn ghost icon sm" onclick={() => { newName = table.name; renaming = true; }} aria-label="Renommer" title="Renommer"><Icon name="pencil" size={14} /></button>
        {/if}
        {#if table.source}
          <span class="src" title={table.source.ref}>
            <Icon name={table.source.kind === "gsheet" ? "sheet" : "file-spreadsheet"} size={13} /> {sourceLabel(table)} · {refreshing ? "lecture…" : ago(table.syncedAt)}
          </span>
          <button type="button" class="ui-btn ghost icon sm" class:spin={refreshing} onclick={() => refresh(true)} disabled={refreshing} aria-label="Actualiser depuis la source" title="Actualiser depuis la source"><Icon name="refresh-cw" size={14} /></button>
        {/if}
        <span class="grow"></span>
        <div class="ui-seg" role="tablist" aria-label="Affichage">
          <button type="button" role="tab" aria-selected={table.view === "grid"} onclick={() => setView("grid")}><Icon name="table" size={14} /> Grille</button>
          <button type="button" role="tab" aria-selected={table.view === "board"} onclick={() => setView("board")}><Icon name="kanban" size={14} /> Étapes</button>
        </div>
        <div class="menuw">
          <button type="button" class="ui-btn ghost icon sm" onclick={() => (menu = !menu)} aria-label="Plus d'actions" aria-expanded={menu}><Icon name="ellipsis" size={16} /></button>
          {#if menu}
            <div class="menu glass-strong anim-drop">
              <button type="button" onclick={exportIt}><Icon name="download" size={14} /> Exporter en CSV (Excel, Sheets)</button>
              {#if table.source}<button type="button" onclick={detach}><Icon name="unlink" size={14} /> Ne plus suivre la source</button>{/if}
              <button type="button" class="danger" onclick={remove}><Icon name="trash-2" size={14} /> Supprimer le tableau</button>
            </div>
          {/if}
        </div>
      </header>
      <div class="tlinks"><LinksBox self={{ kind: "table", id: table.id }} /></div>
      <div class="bar">
        <label class="search"><Icon name="search" size={14} /><input bind:value={query} placeholder="Chercher dans le tableau" aria-label="Chercher" /></label>
        {#if table.view === "board" && cols.filter((c) => c.type === "choice").length > 1}
          <span class="by">Par</span>
          <div class="ui-seg sm">
            {#each cols.filter((c) => c.type === "choice") as c (c.id)}
              <button type="button" aria-pressed={boardCol?.id === c.id} onclick={() => setBoard(c.id)}>{c.name}</button>
            {/each}
          </div>
        {/if}
        <span class="grow"></span>
        <span class="count">{query ? `${shown.length} sur ${rows.length}` : rows.length} ligne{rows.length > 1 ? "s" : ""}{missingCount ? ` · ${missingCount} absente${missingCount > 1 ? "s" : ""} de la source` : ""}</span>
      </div>
      {#if table.view === "board"}
        {#if boardCol}
          <TableBoard columns={cols} rows={shown} boardColumn={boardCol} {taskCounts} onopenrow={(id) => (openRowId = id)}
            onmove={(r, v) => set(r, boardCol, v)}
            onaddrow={async (v) => { const id = await newRow(v ? { [boardCol.id]: v } : {}); if (id) openRowId = id; }} />
        {:else}
          <div class="ui-empty">
            <b>Pas encore d'étapes</b>
            Ajoute une colonne de type « Choix » (par ex. Étape : À contacter, Contacté, Signé) pour voir tes lignes en colonnes.
            <button type="button" class="ui-btn" onclick={() => setView("grid")}>Revenir à la grille</button>
          </div>
        {/if}
      {:else}
        <TableGrid columns={cols} rows={shown} {sort}
          onset={set} onaddrow={() => newRow()} onopenrow={(id) => (openRowId = id)} ondeleterow={removeRow}
          onsavecolumn={saveColumn} onretype={retype} ondeletecolumn={removeColumn} onaddcolumn={newColumn}
          onsort={(colId, dir) => (sort = { colId, dir })} />
      {/if}
    {/if}
  </section>
</div>

{#if creating}
  <NewTableDialog onclose={() => (creating = false)} oncreated={async (id) => { creating = false; await loadMeta(); currentId = id; await loadRows(); app.tablesVersion++; }} />
{/if}
{#if openRow && table}
  <RowDialog columns={cols} row={openRow} onset={set} onclose={() => (openRowId = null)} ondelete={() => removeRow(openRow.id)} />
{/if}

<style>
  .tables { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: var(--sp-3); height: 100%; min-height: 0; width: 100%; }
  aside { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: var(--radius); min-height: 0; overflow: auto; }
  .newt { width: 100%; }
  aside ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  aside li button {
    width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: none; border-radius: var(--r-sm);
    background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  aside li button:hover { background: var(--surface); }
  aside li button.on { background: var(--surface-strong); }
  .tn { display: flex; flex-direction: column; min-width: 0; }
  .tn b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tn small { display: flex; align-items: center; gap: 4px; color: var(--text-muted); font-size: var(--fs-2xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hint { margin: auto 0 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .main { display: flex; flex-direction: column; gap: 10px; min-height: 0; min-width: 0; padding: 14px 16px 12px; border-radius: var(--radius); }
  .muted { color: var(--text-muted); }
  .big { margin: auto; max-width: 420px; }
  header { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
  h2 { margin: 0; font-size: var(--fs-xl); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rename { font: 600 var(--fs-lg) var(--font); max-width: 320px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--accent); background: var(--surface); color: var(--text); outline: none; }
  .src { display: inline-flex; align-items: center; gap: 5px; font-size: var(--fs-xs); color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 340px; }
  .spin :global(svg) { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .grow { flex: 1; }
  .menuw { position: relative; }
  .menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: var(--z-popover); width: 270px; padding: 4px; border-radius: 10px; display: flex; flex-direction: column; }
  .menu button {
    display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: none; border-radius: 6px; background: none;
    color: var(--text); font: inherit; font-size: var(--fs-sm); text-align: left; cursor: pointer;
  }
  .menu button:hover { background: var(--accent-soft); }
  .menu .danger { color: var(--error); }
  .bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tlinks { margin-top: -2px; }
  .search {
    display: flex; align-items: center; gap: 6px; padding: 0 10px; height: 32px; border-radius: var(--r-pill); border: 1px solid var(--border);
    background: var(--surface); color: var(--text-muted); width: 260px; max-width: 100%;
  }
  .search:focus-within { border-color: var(--accent); }
  .search input { flex: 1; min-width: 0; border: none; background: none; color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; }
  .by { font-size: var(--fs-xs); color: var(--text-muted); }
  .count { font-size: var(--fs-xs); color: var(--text-muted); }
</style>
