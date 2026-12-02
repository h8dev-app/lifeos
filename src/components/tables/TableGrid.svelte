<script lang="ts">
  import { focusOnMount } from "../../lib/ui/focus";
  import { tick } from "svelte";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import Icon from "../Icon.svelte";
  import CellView from "./CellView.svelte";
  import ChoiceMenu from "./ChoiceMenu.svelte";
  import ColumnMenu from "./ColumnMenu.svelte";
  import { COLUMN_TYPES, editText, formatCell, type Column, type Row } from "../../lib/tables/tables";

  // The spreadsheet: a click on a cell edits it (Entrée = cell below,
  // Tab = next one, Échap = cancel), a choice opens its list, a check box
  // flips. Columns from the source are read-only (lock). A click on a
  // header opens its settings; "+" adds a column. Long rows: 300 at a time.
  let {
    columns, rows, sort, onset, onaddrow, onopenrow, ondeleterow, onsavecolumn, onretype, ondeletecolumn, onaddcolumn, onsort,
  }: {
    columns: Column[];
    rows: Row[];
    sort: { colId: string; dir: "asc" | "desc" } | null;
    onset: (row: Row, column: Column, raw: string) => void;
    onaddrow: () => Promise<string | null>;
    onopenrow: (rowId: string) => void;
    ondeleterow: (rowId: string) => void;
    onsavecolumn: (c: Column) => void;
    onretype: (c: Column) => void;
    ondeletecolumn: (c: Column) => void;
    onaddcolumn: () => Promise<string | null>;
    onsort: (colId: string, dir: "asc" | "desc") => void;
  } = $props();

  const WIDTH: Record<Column["type"], number> = {
    text: 190, longtext: 240, number: 110, money: 120, date: 130, choice: 150, check: 80, email: 210, phone: 150, url: 190,
  };
  const typeIcon = (c: Column) => COLUMN_TYPES.find((t) => t.type === c.type)?.icon ?? "file-text";
  const editable = (c: Column) => !c.sourceName;

  let limit = $state(300);
  const shown = $derived(rows.slice(0, limit));

  let editing = $state<{ rowId: string; colId: string } | null>(null);
  let draft = $state("");
  let choiceAt = $state<{ row: Row; column: Column; rect: DOMRect } | null>(null);
  let menuAt = $state<{ column: Column; rect: DOMRect } | null>(null);
  let wrap: HTMLDivElement;

  // The menu follows the column as it is saved.
  const menuColumn = $derived(menuAt ? columns.find((c) => c.id === menuAt!.column.id) ?? null : null);
  const choiceColumn = $derived(choiceAt ? columns.find((c) => c.id === choiceAt!.column.id) ?? null : null);

  function start(row: Row, column: Column, el: HTMLElement) {
    if (!editable(column) || row.missing) return;
    if (column.type === "check") {
      onset(row, column, row.cells[column.id] === "1" ? "" : "1");
      return;
    }
    if (column.type === "longtext") {
      onopenrow(row.id);
      return;
    }
    if (column.type === "choice") {
      choiceAt = { row, column, rect: el.getBoundingClientRect() };
      return;
    }
    draft = editText(column.type, row.cells[column.id] ?? "");
    editing = { rowId: row.id, colId: column.id };
  }

  async function focusCell(rowId: string, colId: string) {
    await tick();
    const td = wrap.querySelector<HTMLElement>(`td[data-row="${rowId}"][data-col="${colId}"]`);
    const row = rows.find((r) => r.id === rowId);
    const column = columns.find((c) => c.id === colId);
    if (td && row && column) start(row, column, td);
  }

  function commit(move: "down" | "next" | "prev" | null) {
    const e = editing;
    if (!e) return;
    editing = null;
    const row = rows.find((r) => r.id === e.rowId);
    const column = columns.find((c) => c.id === e.colId);
    if (!row || !column) return;
    if (draft !== editText(column.type, row.cells[column.id] ?? "")) onset(row, column, draft);
    if (!move) return;
    const editables = columns.filter((c) => editable(c) && c.type !== "check" && c.type !== "longtext" && c.type !== "choice");
    if (move === "down") {
      const next = shown[shown.findIndex((r) => r.id === row.id) + 1];
      if (next) focusCell(next.id, column.id);
    } else {
      const i = editables.findIndex((c) => c.id === column.id);
      const c = editables[i + (move === "next" ? 1 : -1)];
      if (c) focusCell(row.id, c.id);
    }
  }

  function key(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); commit("down"); }
    else if (e.key === "Tab") { e.preventDefault(); commit(e.shiftKey ? "prev" : "next"); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editing = null; }
  }

  async function addRow() {
    const id = await onaddrow();
    const first = columns.find((c) => editable(c) && (c.type === "text" || c.type === "email"));
    if (id && first) {
      limit = Math.max(limit, rows.length + 1);
      focusCell(id, first.id);
    }
  }
  async function addColumn() {
    const id = await onaddcolumn();
    await tick();
    const th = id ? wrap.querySelector<HTMLElement>(`th[data-col="${id}"]`) : null;
    const c = columns.find((x) => x.id === id);
    if (th && c) {
      th.scrollIntoView({ inline: "nearest", block: "nearest" });
      menuAt = { column: c, rect: th.getBoundingClientRect() };
    }
  }
  const link = (c: Column, v: string) =>
    !v ? null : c.type === "email" ? `mailto:${v}` : c.type === "phone" ? `tel:${v.replace(/[^\d+]/g, "")}` : c.type === "url" ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null;
  const inputMode = (c: Column) => (c.type === "money" || c.type === "number" ? "decimal" : c.type === "phone" ? "tel" : c.type === "email" ? "email" : "text");
</script>

<div class="wrap scrolls" bind:this={wrap}>
  <table>
    <colgroup>
      <col style:width="46px" />
      {#each columns as c (c.id)}<col style:width="{WIDTH[c.type]}px" />{/each}
      <col style:width="48px" />
    </colgroup>
    <thead>
      <tr>
        <th class="gut"></th>
        {#each columns as c, i (c.id)}
          <th data-col={c.id} class:first={i === 0}>
            <button type="button" class="head" onclick={(e) => (menuAt = { column: c, rect: e.currentTarget.getBoundingClientRect() })}
              title={c.sourceName ? `${c.name} · vient de la source` : `${c.name} · réglages de la colonne`}>
              <Icon name={c.sourceName ? "lock" : typeIcon(c)} size={12} />
              <span>{c.name}</span>
              {#if c.followup}<Icon name="bell" size={11} />{/if}
              {#if sort?.colId === c.id}<Icon name={sort.dir === "asc" ? "arrow-up" : "arrow-down"} size={11} />{/if}
            </button>
          </th>
        {/each}
        <th class="addcol"><button type="button" class="head plus" onclick={addColumn} title="Ajouter une colonne" aria-label="Ajouter une colonne"><Icon name="plus" size={14} /></button></th>
      </tr>
    </thead>
    <tbody>
      {#each shown as r, ri (r.id)}
        <tr class:missing={r.missing} title={r.missing ? "Plus dans la source : gardée ici" : undefined}>
          <td class="gut">
            <span class="n">{ri + 1}</span>
            <span class="rtools">
              <button type="button" onclick={() => onopenrow(r.id)} aria-label="Ouvrir la fiche" title="Ouvrir la fiche"><Icon name="maximize-2" size={12} /></button>
              <button type="button" class="del" onclick={() => ondeleterow(r.id)} aria-label="Supprimer la ligne" title="Supprimer la ligne"><Icon name="trash-2" size={12} /></button>
            </span>
          </td>
          {#each columns as c, i (c.id)}
            {@const v = r.cells[c.id] ?? ""}
            <td data-row={r.id} data-col={c.id} class:first={i === 0} class:ro={!editable(c)} class:editing={editing?.rowId === r.id && editing?.colId === c.id}
              onclick={(e) => { if (!(editing?.rowId === r.id && editing?.colId === c.id)) start(r, c, e.currentTarget); }}>
              {#if editing?.rowId === r.id && editing?.colId === c.id}
                <input class="ed" type="text" inputmode={inputMode(c)} placeholder={c.type === "date" ? "12/03, demain, lundi, +3" : ""} bind:value={draft} use:focusOnMount
                  onkeydown={key} onblur={() => commit(null)} aria-label={c.name} />
              {:else}
                <div class="cell">
                  <CellView column={c} value={v} />
                  {#if link(c, v)}
                    <button type="button" class="go" title="Ouvrir" aria-label="Ouvrir {formatCell(c.type, v)}"
                      onclick={(e) => { e.stopPropagation(); openUrl(link(c, v)!).catch(() => {}); }}><Icon name={c.type === "email" ? "mail" : c.type === "phone" ? "phone" : "external-link"} size={12} /></button>
                  {/if}
                </div>
              {/if}
            </td>
          {/each}
          <td class="end"></td>
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="foot">
    <button type="button" class="addrow" onclick={addRow}><Icon name="plus" size={14} /> Nouvelle ligne</button>
    {#if rows.length > limit}
      <button type="button" class="ui-btn sm ghost" onclick={() => (limit += 300)}>Afficher {Math.min(300, rows.length - limit)} de plus ({rows.length - limit} cachées)</button>
    {/if}
  </div>
</div>

{#if menuAt && menuColumn}
  {#key menuColumn.id}
    <ColumnMenu column={menuColumn} anchor={menuAt.rect} onclose={() => (menuAt = null)}
      onsave={onsavecolumn} onretype={onretype} onsort={(dir) => onsort(menuColumn.id, dir)}
      ondelete={() => { const c = menuColumn; menuAt = null; ondeletecolumn(c); }} />
  {/key}
{/if}
{#if choiceAt && choiceColumn}
  <ChoiceMenu column={choiceColumn} value={choiceAt.row.cells[choiceColumn.id] ?? ""} anchor={choiceAt.rect} onclose={() => (choiceAt = null)}
    onpick={(v) => { const a = choiceAt!; const c = choiceColumn; choiceAt = null; onset(a.row, c, v); }}
    onnew={(v) => { const a = choiceAt!; const c = choiceColumn; choiceAt = null;
      onsavecolumn({ ...c, choices: [...c.choices, { value: v, color: ["#94a3b8", "#60a5fa", "#a78bfa", "#f59e0b", "#22c55e", "#ef4444"][c.choices.length % 6] }] });
      onset(a.row, c, v); }} />
{/if}

<style>
  .wrap { flex: 1; min-height: 0; overflow: auto; border-radius: var(--r-md); }
  table { border-collapse: separate; border-spacing: 0; table-layout: fixed; width: max-content; min-width: 100%; font-size: var(--fs-sm); }
  th, td { border-bottom: 1px solid var(--border); border-right: 1px solid color-mix(in srgb, var(--border) 60%, transparent); padding: 0; }
  /* Fixed header and first columns: opaque, the cells pass under them. */
  .wrap { --solid: color-mix(in srgb, var(--text) 9%, var(--panel)); --solid-head: color-mix(in srgb, var(--text) 13%, var(--panel)); }
  thead th {
    position: sticky; top: 0; z-index: 2; background: var(--solid-head);
    text-align: left; font-weight: 600; height: 34px;
  }
  .gut { position: sticky; left: 0; z-index: 1; background: var(--solid); text-align: center; color: var(--text-muted); font-size: var(--fs-2xs); }
  thead .gut { z-index: 3; background: var(--solid-head); }
  th.first, td.first { position: sticky; left: 46px; z-index: 1; background: var(--solid); box-shadow: 1px 0 0 var(--border); }
  thead th.first { z-index: 3; }
  td.first { font-weight: 600; }
  .head {
    display: flex; align-items: center; gap: 6px; width: 100%; height: 100%; padding: 0 10px; border: none; background: none;
    color: var(--text-2); font: inherit; font-size: var(--fs-xs); cursor: pointer; text-align: left;
  }
  .head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .head:hover { color: var(--text); background: var(--surface); }
  .head.plus { justify-content: center; }
  tbody tr:hover td { background: color-mix(in srgb, var(--accent) 6%, transparent); }
  tbody tr:hover td.first, tbody tr:hover td.gut { background: color-mix(in srgb, var(--accent) 6%, var(--solid)); }
  td { height: 34px; cursor: cell; position: relative; }
  td.ro { cursor: default; color: var(--text-2); }
  td.editing { box-shadow: inset 0 0 0 2px var(--accent); }
  .cell { display: flex; align-items: center; gap: 4px; height: 34px; padding: 0 10px; min-width: 0; overflow: hidden; }
  .cell > :global(:first-child) { flex: 1; min-width: 0; }
  .go { display: none; flex-shrink: 0; padding: 3px; border: none; border-radius: 5px; background: var(--surface); color: var(--text-2); cursor: pointer; }
  td:hover .go { display: grid; place-items: center; }
  .go:hover { color: var(--accent); }
  .ed { width: 100%; height: 34px; padding: 0 9px; border: none; background: var(--surface); color: var(--text); font: inherit; outline: none; }
  .missing td { opacity: 0.5; }
  .missing td.first::after { content: "absent de la source"; margin-left: 6px; font-size: var(--fs-2xs); font-weight: 400; color: var(--text-muted); }
  .n { display: inline; }
  .rtools { display: none; gap: 1px; justify-content: center; }
  tr:hover .rtools { display: inline-flex; }
  tr:hover .n { display: none; }
  .rtools button { padding: 3px; border: none; border-radius: 5px; background: none; color: var(--text-muted); cursor: pointer; }
  .rtools button:hover { color: var(--text); background: var(--surface); }
  .rtools .del:hover { color: var(--error); }
  .end, .addcol { border-right: none; }
  .foot { display: flex; align-items: center; gap: 10px; padding: 8px 4px; position: sticky; left: 0; }
  .addrow {
    display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: var(--r-md); border: 1px dashed var(--border);
    background: none; color: var(--text-2); font: 500 var(--fs-sm) var(--font); cursor: pointer;
  }
  .addrow:hover { color: var(--text); border-color: var(--accent); }
</style>
