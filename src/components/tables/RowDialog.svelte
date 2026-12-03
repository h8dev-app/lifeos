<script lang="ts">
  import { listSessions } from "../../lib/db/sessions";
  import { hourlyRate, hoursText, minutesOn } from "../../lib/work/sessions";
  import { app } from "../../lib/app.svelte";
  import { listDocs } from "../../lib/db/pro";
  import { formatEuros } from "../../lib/finance/finance";
  import { STATUS, type ProDoc } from "../../lib/pro/pro";
  import LinksBox from "../links/LinksBox.svelte";
  import Icon from "../Icon.svelte";
  import Select from "../Select.svelte";
  import CellView from "./CellView.svelte";
  import { portal } from "../../lib/ui/portal";
  import { addDays } from "../../lib/dates";
  import { clock } from "../../lib/now.svelte";
  import { editText, rowTitle, type Column, type Row } from "../../lib/tables/tables";

  // One row as a form: every column, long notes in full. Each field is
  // saved when it is left. Follow-up dates: "+2 j", "+1 sem." buttons.
  let { columns, row, onset, ondelete, onclose }: {
    columns: Column[];
    row: Row;
    onset: (row: Row, column: Column, raw: string) => void;
    ondelete: () => void;
    onclose: () => void;
  } = $props();

  const shownValue = (c: Column) => editText(c.type, row.cells[c.id] ?? "");

  // Quotes and invoices of this client (Finance › Pro).
  let docs = $state<ProDoc[]>([]);
  $effect(() => {
    void app.financeVersion;
    const id = row.id;
    listDocs().then((l) => (docs = l.filter((d) => d.rowId === id))).catch(() => {});
  });
  // Time spent on this client (work sessions) and the hourly rate it gives.
  let spent = $state(0);
  $effect(() => {
    void app.sessionsVersion;
    const id = row.id;
    listSessions().then((l) => (spent = minutesOn(l, "row", id, Date.now()))).catch(() => {});
  });
  const rate = $derived(hourlyRate(docs.filter((d) => d.kind === "invoice" && d.status === "paid").reduce((s, d) => s + d.amountCents, 0), spent));

  function newDoc(kind: "quote" | "invoice", existing?: ProDoc) {
    app.openDoc = existing ? { kind, docId: existing.id } : { kind, start: { kind, client: rowTitle(row, columns), rowId: row.id } };
    app.financeTab = "pro";
    app.view = "finance";
    onclose();
  }
  function save(c: Column, raw: string) {
    if (raw !== shownValue(c)) onset(row, c, raw);
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong scrolls" role="dialog" aria-modal="true" aria-labelledby="row-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <header>
      <h2 id="row-title">{rowTitle(row, columns)}</h2>
      <button type="button" class="ui-btn ghost icon sm" onclick={onclose} aria-label="Fermer"><Icon name="x" size={16} /></button>
    </header>
    {#if row.missing}<p class="miss">Cette ligne n'est plus dans la source. Elle reste ici avec ce que tu y as noté.</p>{/if}
    <div class="lk"><LinksBox self={{ kind: "row", id: row.id }} onnavigate={onclose} /></div>
    <div class="docs">
      <span class="dl"><Icon name="wallet" size={13} /> Devis & factures</span>
      {#each docs as d (d.id)}
        <button type="button" class="doc" onclick={() => newDoc(d.kind, d)} title="Ouvrir dans Finance › Pro">
          <span class="num">{d.number}</span> {formatEuros(d.amountCents, true)} <span class="ui-badge {STATUS[d.status].tone}">{STATUS[d.status].label}</span>
        </button>
      {/each}
      {#if spent >= 1}<span class="spent" title="Séances de travail sur ce client"><Icon name="alarm-clock" size={12} /> {hoursText(spent)}{#if rate} · {formatEuros(rate, true)}/h{/if}</span>{/if}
      <button type="button" class="add" onclick={() => newDoc("quote")}><Icon name="plus" size={12} /> Devis</button>
      <button type="button" class="add" onclick={() => newDoc("invoice")}><Icon name="plus" size={12} /> Facture</button>
    </div>
    <div class="fields">
      {#each columns as c (c.id)}
        <div class="field" class:wide={c.type === "longtext"}>
          <span class="label">{#if c.sourceName}<Icon name="lock" size={11} />{/if}{c.name}</span>
          {#if c.sourceName}
            <div class="ro"><CellView column={c} value={row.cells[c.id] ?? ""} /></div>
          {:else if c.type === "longtext"}
            <textarea rows="5" value={row.cells[c.id] ?? ""} onblur={(e) => save(c, e.currentTarget.value)} placeholder="Notes, échanges, prochaines étapes…"></textarea>
          {:else if c.type === "choice"}
            <Select label={c.name} value={row.cells[c.id] ?? ""} placeholder="—"
              options={[{ value: "", label: "—" }, ...c.choices.map((x) => ({ value: x.value, label: x.value, color: x.color }))]}
              onchange={(v) => save(c, v)} />
          {:else if c.type === "check"}
            <label class="chk"><input type="checkbox" checked={row.cells[c.id] === "1"} onchange={(e) => onset(row, c, e.currentTarget.checked ? "1" : "")} /> Oui</label>
          {:else if c.type === "date"}
            <div class="date">
              <input type="text" value={shownValue(c)} placeholder="12/03, demain, lundi, +3"
                onblur={(e) => save(c, e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
              {#if c.followup}
                <button type="button" class="ui-btn sm ghost" onclick={() => onset(row, c, addDays(clock.today, 2))}>+2 j</button>
                <button type="button" class="ui-btn sm ghost" onclick={() => onset(row, c, addDays(clock.today, 7))}>+1 sem.</button>
              {/if}
            </div>
          {:else}
            <input type="text" value={shownValue(c)} inputmode={c.type === "money" || c.type === "number" ? "decimal" : "text"}
              onblur={(e) => save(c, e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          {/if}
        </div>
      {/each}
    </div>
    <div class="actions">
      <button type="button" class="ui-btn ghost danger" onclick={ondelete}><Icon name="trash-2" size={14} /> Supprimer la ligne</button>
      <span class="grow"></span>
      <button type="button" class="ui-btn primary" onclick={onclose}>Fermer</button>
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(620px, calc(100% - 32px)); border-radius: var(--radius); padding: 18px 20px; max-height: 86vh; overflow: auto; }
  header { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  h2 { flex: 1; margin: 0; font-size: var(--fs-lg); overflow-wrap: anywhere; }
  .miss { margin: 0 0 10px; padding: 8px 10px; border-radius: 8px; background: var(--surface); font-size: var(--fs-xs); color: var(--text-2); }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
  .field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .field.wide { grid-column: 1 / -1; }
  .label { display: flex; align-items: center; gap: 5px; font-size: var(--fs-xs); color: var(--text-muted); }
  input[type="text"], textarea {
    width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface);
    color: var(--text); font: inherit; outline: none; resize: vertical;
  }
  input:focus, textarea:focus { border-color: var(--accent); }
  .field :global(.select), .field :global(.trigger) { width: 100%; }
  .ro { min-height: 36px; display: flex; align-items: center; padding: 0 2px; color: var(--text-2); }
  .ro > :global(*) { flex: 1; min-width: 0; }
  .chk { display: flex; align-items: center; gap: 8px; min-height: 36px; cursor: pointer; }
  .chk input { accent-color: var(--accent); width: 16px; height: 16px; }
  .date { display: flex; gap: 4px; align-items: center; }
  .date input { flex: 1; }
  .lk { margin: 0 0 8px; }
  .docs { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin: 0 0 14px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
  .dl { display: inline-flex; align-items: center; gap: 5px; margin-right: 4px; font-size: var(--fs-xs); color: var(--text-muted); }
  .doc { display: inline-flex; align-items: center; gap: 6px; padding: 3px 4px 3px 9px; border-radius: var(--r-pill); border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .doc .num { font-family: var(--mono); color: var(--text-2); }
  .spent { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-xs); color: var(--text-2); margin-right: 4px; }
  .add { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: var(--r-pill); border: 1px dashed var(--border); background: none; color: var(--text-2); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .add:hover { color: var(--text); border-color: var(--accent); }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 16px; }
  .grow { flex: 1; }
  .danger { color: var(--error); }
  @media (max-width: 560px) { .fields { grid-template-columns: 1fr; } }
</style>
