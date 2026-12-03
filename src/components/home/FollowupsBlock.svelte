<script lang="ts">
  import { listDocs } from "../../lib/db/pro";
  import { daysLate, isLate, type ProDoc } from "../../lib/pro/pro";
  import { formatEuros } from "../../lib/finance/finance";
  import Icon from "../Icon.svelte";
  import { app, done, guard, say } from "../../lib/app.svelte";
  import { listColumns, listRows, listTables, setCell } from "../../lib/db/tables";
  import { addDays } from "../../lib/dates";
  import { clock } from "../../lib/now.svelte";
  import { dueFollowups, formatCell, type Column, type DataTable, type Followup, type Row } from "../../lib/tables/tables";

  // Follow-ups of the tables (Prochaine relance): late, today, this week.
  // "+2 j" / "+1 sem." move the date, "Fait" clears it; a click opens the row.
  let data = $state<{ tables: DataTable[]; columns: Column[]; rows: Row[] } | null>(null);
  let lateDocs = $state<ProDoc[]>([]);
  $effect(() => {
    void app.tablesVersion;
    void app.financeVersion;
    guard(() => Promise.all([listTables(), listColumns(), listRows(), listDocs()])).then((r) => {
      if (r) data = { tables: r[0], columns: r[1], rows: r[2] };
      if (r) lateDocs = r[3].filter((d) => isLate(d, clock.today));
    });
  });
  function openDoc(d: ProDoc) {
    app.openDoc = { kind: d.kind, docId: d.id };
    app.financeTab = "pro";
    app.view = "finance";
  }
  const list = $derived(data ? dueFollowups(data.tables, data.columns, data.rows, clock.today, addDays(clock.today, 7)) : []);
  const hasFollowupColumn = $derived(!!data?.columns.some((c) => c.followup));
  const groups = $derived([
    { label: "En retard", items: list.filter((f) => f.date < clock.today), tone: "late" },
    { label: "Aujourd'hui", items: list.filter((f) => f.date === clock.today), tone: "today" },
    { label: "Cette semaine", items: list.filter((f) => f.date > clock.today), tone: "" },
  ].filter((g) => g.items.length));

  // The step of the row (first choice column), shown next to the table name.
  const stepOf = (f: Followup) => {
    const c = data?.columns.find((x) => x.tableId === f.table.id && x.type === "choice");
    const v = c ? f.row.cells[c.id] : "";
    return v ? { value: v, color: c!.choices.find((x) => x.value === v)?.color ?? "#94a3b8" } : null;
  };

  async function move(f: Followup, date: string, msg: string) {
    if (!(await done(() => setCell(f.row.id, f.column, date)))) return;
    app.tablesVersion++;
    say(msg, "ok");
  }
  function open(f: Followup) {
    app.openTable = { tableId: f.table.id, rowId: f.row.id };
    app.view = "tables";
  }
  const when = (d: string) => (d === clock.today ? "aujourd'hui" : d === addDays(clock.today, 1) ? "demain" : formatCell("date", d, clock.today));
</script>

{#if lateDocs.length}
  <p class="group late"><span>Factures impayées</span><span>{lateDocs.length}</span></p>
  <ul>
    {#each lateDocs as d (d.id)}
      <li>
        <button type="button" class="main" onclick={() => openDoc(d)} title="Ouvrir dans Finance › Pro">
          <b>{d.client || d.number}</b>
          <small>{d.number} · {formatEuros(d.amountCents, true)} · en retard de {daysLate(d.dueOn!, clock.today)} j</small>
        </button>
      </li>
    {/each}
  </ul>
{/if}
{#if !data}
  <p class="muted">…</p>
{:else if !list.length && lateDocs.length}
  <span></span>
{:else if !list.length}
  <p class="ui-empty">
    <b>{hasFollowupColumn ? "Aucune relance cette semaine" : "Aucune relance"}</b>
    {hasFollowupColumn ? "Tout est à jour." : "Dans Tableaux, crée un tableau « Clients & prospects » : la date « Prochaine relance » s'affiche ici le jour venu."}
  </p>
{:else}
  {#each groups as g (g.label)}
    <p class="group {g.tone}"><span>{g.label}</span><span>{g.items.length}</span></p>
    <ul>
      {#each g.items as f (f.row.id + f.column.id)}
        {@const step = stepOf(f)}
        <li>
          <button type="button" class="main" onclick={() => open(f)} title="Ouvrir la fiche">
            <b>{f.title}</b>
            <small>{f.table.name}{#if step} · <i style:--c={step.color}>{step.value}</i>{/if}{#if g.tone !== "today"} · {when(f.date)}{/if}</small>
          </button>
          <span class="acts">
            <button type="button" class="ui-btn sm ghost" onclick={() => move(f, addDays(clock.today, 2), `${f.title} : relance dans 2 jours.`)} title="Relancer dans 2 jours">+2 j</button>
            <button type="button" class="ui-btn sm ghost" onclick={() => move(f, addDays(clock.today, 7), `${f.title} : relance dans une semaine.`)} title="Relancer dans une semaine">+1 sem.</button>
            <button type="button" class="ui-btn sm icon done" onclick={() => move(f, "", `${f.title} : relance faite.`)} title="Relance faite" aria-label="Relance faite : {f.title}"><Icon name="check" size={14} /></button>
          </span>
        </li>
      {/each}
    </ul>
  {/each}
{/if}

<style>
  .muted { color: var(--text-muted); }
  .group { display: flex; justify-content: space-between; margin: 8px 0 4px; font-size: var(--fs-2xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
  .group:first-child { margin-top: 0; }
  .group.late { color: var(--error); }
  .group.today { color: var(--warn); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 10px; border-radius: var(--r-sm); background: var(--surface); }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 2px 0; border: none; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
  .main b { font-weight: 600; font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .main small { font-size: var(--fs-2xs); color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .main small i { font-style: normal; color: color-mix(in srgb, var(--c) 75%, var(--text)); }
  .main:hover b { color: var(--accent); }
  .acts { display: flex; gap: 1px; flex-shrink: 0; }
  .acts .ui-btn { padding-inline: 6px; }
  .done:hover { color: var(--ok); border-color: var(--ok); }
</style>
