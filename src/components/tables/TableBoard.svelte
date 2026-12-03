<script lang="ts">
  import Icon from "../Icon.svelte";
  import CellView from "./CellView.svelte";
  import { boardGroups, formatCell, rowTitle, type Column, type Row } from "../../lib/tables/tables";

  // Steps side by side (À contacter → Signé): a card per row, dragged from
  // one step to the next; the total amount of each step on top.
  let { columns, rows, boardColumn, taskCounts = {}, onmove, onopenrow, onaddrow }: {
    columns: Column[];
    rows: Row[];
    boardColumn: Column;
    /** Open tasks linked to each row. */
    taskCounts?: Record<string, number>;
    onmove: (row: Row, value: string) => void;
    onopenrow: (rowId: string) => void;
    onaddrow: (value: string) => void;
  } = $props();

  const money = $derived(columns.find((c) => c.type === "money") ?? null);
  const groups = $derived(boardGroups(rows.filter((r) => !r.missing), boardColumn, money));
  // Two details under the title: the amount and the follow-up date, else the next filled cells.
  const details = $derived.by(() => {
    const title = columns.find((c) => c.type === "text");
    const pref = columns.filter((c) => c.id !== boardColumn.id && c.id !== title?.id && (c.type === "money" || (c.type === "date" && c.followup)));
    const rest = columns.filter((c) => c.id !== boardColumn.id && c.id !== title?.id && !pref.includes(c) && c.type !== "longtext" && c.type !== "check");
    return [...pref, ...rest];
  });
  const editable = $derived(!boardColumn.sourceName);

  let dragging = $state<string | null>(null);
  let over = $state<string | null>(null);

  function drop(value: string) {
    const row = rows.find((r) => r.id === dragging);
    over = null;
    dragging = null;
    if (row && (row.cells[boardColumn.id] ?? "") !== value) onmove(row, value);
  }
  const euros = (n: number) => formatCell("money", String(n));
</script>

<div class="board scrolls">
  {#each groups as g (g.value + g.label)}
    <section class="col" class:over={over === g.value} style:--c={g.color}
      ondragover={(e) => { if (dragging && editable) { e.preventDefault(); over = g.value; } }}
      ondragleave={() => { if (over === g.value) over = null; }}
      ondrop={(e) => { e.preventDefault(); drop(g.value); }} aria-label={g.label}>
      <header>
        <i></i><b>{g.label}</b><span class="n">{g.rows.length}</span>
        {#if money && g.total}<span class="sum">{euros(g.total)}</span>{/if}
      </header>
      <div class="cards">
        {#each g.rows as r (r.id)}
          <button type="button" class="card" draggable={editable}
            ondragstart={(e) => { dragging = r.id; e.dataTransfer?.setData("text/plain", r.id); }}
            ondragend={() => { dragging = null; over = null; }}
            onclick={() => onopenrow(r.id)}>
            <b>{rowTitle(r, columns)}</b>
            {#if taskCounts[r.id]}<span class="tk" title="Tâches liées à faire"><Icon name="square-check" size={11} /> {taskCounts[r.id]} à faire</span>{/if}
            {#each details.filter((c) => r.cells[c.id]).slice(0, 2) as c (c.id)}
              <span class="d"><CellView column={c} value={r.cells[c.id]} /></span>
            {/each}
          </button>
        {/each}
        {#if editable && g.value !== "" || editable && g.rows.length === 0}
          <button type="button" class="add" onclick={() => onaddrow(g.value)}><Icon name="plus" size={13} /> Ajouter</button>
        {/if}
      </div>
    </section>
  {/each}
</div>
{#if !editable}
  <p class="ro"><Icon name="lock" size={12} /> « {boardColumn.name} » vient de la source : les étapes se changent dans le fichier.</p>
{/if}

<style>
  .board { flex: 1; min-height: 0; display: flex; gap: 10px; overflow: auto; padding-bottom: 6px; }
  .col {
    flex: 0 0 230px; display: flex; flex-direction: column; min-height: 0; border-radius: var(--r-md);
    background: color-mix(in srgb, var(--c) 7%, var(--surface)); border: 1px solid color-mix(in srgb, var(--c) 22%, transparent);
    transition: border-color var(--dur-1), background-color var(--dur-1);
  }
  .col.over { border-color: var(--c); background: color-mix(in srgb, var(--c) 16%, var(--surface)); }
  header { display: flex; align-items: center; gap: 7px; padding: 10px 12px 8px; font-size: var(--fs-sm); }
  header i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); flex-shrink: 0; }
  header b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .n { font-size: var(--fs-xs); color: var(--text-muted); }
  .sum { margin-left: auto; font-size: var(--fs-xs); font-weight: 600; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cards { display: flex; flex-direction: column; gap: 6px; padding: 0 8px 10px; overflow: auto; min-height: 40px; }
  .card {
    display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 9px 11px; border-radius: var(--r-sm);
    border: 1px solid var(--border); background: var(--surface-strong); color: var(--text); font: inherit; font-size: var(--fs-sm);
    text-align: left; cursor: grab; transition: transform var(--dur-1), box-shadow var(--dur-1), border-color var(--dur-1);
  }
  .card:hover { border-color: color-mix(in srgb, var(--c) 60%, transparent); transform: translateY(-1px); box-shadow: var(--e-2); }
  .card b { font-weight: 600; overflow-wrap: anywhere; }
  .d { font-size: var(--fs-xs); color: var(--text-2); min-width: 0; }
  .tk { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-2xs); color: var(--accent); }
  .d :global(.num) { text-align: left; }
  .add {
    display: flex; align-items: center; gap: 5px; padding: 6px 8px; border: none; border-radius: var(--r-sm); background: none;
    color: var(--text-muted); font: inherit; font-size: var(--fs-xs); cursor: pointer;
  }
  .add:hover { color: var(--text); background: var(--surface); }
  .ro { margin: 6px 0 0; display: flex; align-items: center; gap: 6px; font-size: var(--fs-xs); color: var(--text-muted); }
</style>
