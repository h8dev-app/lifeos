<script lang="ts">
  import Kpi from "./Kpi.svelte";
  import Columns from "../charts/Columns.svelte";
  import LineChart from "../charts/LineChart.svelte";
  import Donut from "../charts/Donut.svelte";
  import {
    addMonths, byCategory, categoryMonths, change, formatEuros, lastMonths, monthItems, monthLabel, monthSeries,
    type FinCategory, type Recurring, type Txn,
  } from "../../lib/finance/finance";

  // Over several months: incomes / expenses / transfers per month, expenses
  // per category per month, savings over time, the split by category and
  // how each category moved against the period before. Everything also as a table.
  let { month, txns, recurring, categories, today }: {
    month: string;
    txns: Txn[];
    recurring: Recurring[];
    categories: FinCategory[];
    today: string;
  } = $props();

  const KEY = "lifeos.finance.period";
  const read = () => { try { return Number(localStorage.getItem(KEY)) || 6; } catch { return 6; } };
  let period = $state<number>(read());
  $effect(() => { try { localStorage.setItem(KEY, String(period)); } catch { /* private storage */ } });
  let asTable = $state(false);

  const months = $derived(lastMonths(month, period));
  const series = $derived(monthSeries(months, txns, recurring, today));
  const prevMonths = $derived(lastMonths(addMonths(month, -period), period));
  // Past items only: obligations still to come are not spent yet.
  const itemsOf = (list: string[]) => list.flatMap((m) => monthItems(m, txns, recurring, today)).filter((t) => !t.upcoming);
  const periodItems = $derived(itemsOf(months));
  const prevItems = $derived(itemsOf(prevMonths));

  const sum = (k: "income" | "expense" | "transfer" | "balance") => series.reduce((n, p) => n + p[k], 0);
  const income = $derived(sum("income"));
  const expense = $derived(sum("expense"));
  const saved = $derived(sum("balance"));
  const rate = $derived(income ? Math.round((saved / income) * 100) : null);
  const prevExpense = $derived(prevItems.filter((t) => t.kind === "expense").reduce((n, t) => n + t.amountCents, 0));

  const flows = $derived({
    months,
    series: [
      { key: "income", label: "Revenus", color: "var(--fin-income)" },
      { key: "expense", label: "Dépenses", color: "var(--fin-expense)" },
      { key: "transfer", label: "Virements", color: "var(--fin-transfer)" },
    ],
    values: { income: series.map((p) => p.income), expense: series.map((p) => p.expense), transfer: series.map((p) => p.transfer) },
  });
  const byCat = $derived(categoryMonths(months, txns, recurring, categories, today));
  const split = $derived(byCategory(periodItems, categories));
  // Per category: total, monthly average, change against the period before (all categories, unfolded).
  const catRows = $derived.by(() => {
    const now = byCategory(periodItems, categories, "expense", 99);
    const before = byCategory(prevItems, categories, "expense", 99);
    return now.map((r) => {
      const b = before.find((x) => x.id === r.id)?.cents ?? 0;
      return { ...r, avg: Math.round(r.cents / period), delta: change(r.cents, b) };
    });
  });
  const PERIODS = [3, 6, 12];
</script>

<div class="bar glass">
  <span class="title">Sur</span>
  <div class="seg" role="radiogroup" aria-label="Période">
    {#each PERIODS as n (n)}
      <button role="radio" aria-checked={period === n} class:on={period === n} onclick={() => (period = n)}>{n} mois</button>
    {/each}
  </div>
  <span class="range">{monthLabel(months[0])} → {monthLabel(months[months.length - 1])}</span>
  <span class="grow"></span>
  <button class="toggle" onclick={() => (asTable = !asTable)}>{asTable ? "Voir les graphiques" : "Voir en tableau"}</button>
</div>

<div class="kpis">
  <Kpi label="Revenus" icon="arrow-down-left" value={formatEuros(income, true)} note="{formatEuros(Math.round(income / period), true)} / mois en moyenne" />
  <Kpi label="Dépenses" icon="arrow-up-right" value={formatEuros(expense, true)}
    note={(() => { const c = change(expense, prevExpense); return c === null ? `${formatEuros(Math.round(expense / period), true)} / mois` : `${c > 0 ? "+" : ""}${c} % vs les ${period} mois d'avant`; })()} />
  <Kpi label={saved < 0 ? "Déficit" : "Mis de côté"} icon="piggy-bank" tone={saved < 0 ? "bad" : ""} value={formatEuros(saved, true)}
    note="revenus − dépenses − virements" />
  <Kpi label="Taux d'épargne" icon="trending-up" value={rate === null ? "—" : `${rate} %`} note="part des revenus non dépensée" />
</div>

{#if asTable}
  <section class="card glass solo">
    <h3>Par mois</h3>
    <table>
      <thead><tr><th>Mois</th><th class="n">Revenus</th><th class="n">Dépenses</th><th class="n">Virements</th><th class="n">Solde</th><th class="n">Cumul</th></tr></thead>
      <tbody>
        {#each series as p (p.month)}
          <tr><td class="m">{monthLabel(p.month)}</td><td class="n">{formatEuros(p.income)}</td><td class="n">{formatEuros(p.expense)}</td>
            <td class="n">{formatEuros(p.transfer)}</td><td class="n">{formatEuros(p.balance)}</td><td class="n">{formatEuros(p.cumulative)}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>
{:else}
  <div class="grid">
    <section class="card glass wide">
      <h3>Revenus, dépenses et virements par mois</h3>
      <Columns months={flows.months} series={flows.series} values={flows.values} />
    </section>
    <section class="card glass">
      <h3>Dépenses par catégorie, mois par mois</h3>
      {#if byCat.series.length}
        <Columns {months} series={byCat.series} values={byCat.values} stacked />
      {:else}<p class="empty">Aucune dépense sur la période.</p>{/if}
    </section>
    <section class="card glass">
      <h3>Mis de côté, cumulé</h3>
      <LineChart {months} values={series.map((p) => p.cumulative)} label="Cumul" color="var(--fin-income)" />
    </section>
    <section class="card glass wide">
      <h3>Répartition des dépenses sur {period} mois</h3>
      {#if split.length}<Donut rows={split} title={`${period} mois`} />{:else}<p class="empty">Aucune dépense sur la période.</p>{/if}
    </section>
  </div>
{/if}

<section class="card glass solo">
  <h3>Catégories : total, moyenne par mois, évolution</h3>
  {#if catRows.length}
    <table>
      <thead><tr><th>Catégorie</th><th class="n">Total</th><th class="n">Par mois</th><th class="n">Part</th><th class="n">vs {period} mois d'avant</th></tr></thead>
      <tbody>
        {#each catRows as r (r.name)}
          <tr>
            <td><span class="cat"><i style:background={r.color}></i>{r.name}</span></td>
            <td class="n">{formatEuros(r.cents)}</td>
            <td class="n">{formatEuros(r.avg)}</td>
            <td class="n">{Math.round(r.share * 100)} %</td>
            <td class="n">{r.delta === null ? "nouveau" : `${r.delta > 0 ? "+" : ""}${r.delta} %`}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}<p class="empty">Aucune dépense sur la période.</p>{/if}
</section>

<style>
  .bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-radius: var(--radius); }
  .title { font-size: 13px; color: var(--text-muted); }
  .range { font-size: 13px; color: var(--text-muted); text-transform: capitalize; }
  .grow { flex: 1; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { border: none; background: transparent; color: var(--text-muted); padding: 6px 12px; font: inherit; font-size: 13px; cursor: pointer; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .toggle { background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 6px 12px; font: inherit; font-size: 13px; cursor: pointer; }
  .toggle:hover { border-color: var(--accent); }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin-top: 12px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
  @media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } }
  .card { border-radius: var(--radius); padding: 16px 18px; min-width: 0; }
  .card.wide { grid-column: 1 / -1; }
  .solo { margin-top: 12px; }
  h3 { margin: 0 0 12px; font-size: 14px; font-weight: 600; }
  .empty { margin: 0; color: var(--text-muted); font-size: 13px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; font-size: 12px; font-weight: 600; color: var(--text-muted); padding: 6px 10px; border-bottom: 1px solid var(--border); }
  td { padding: 8px 10px; border-bottom: 1px solid var(--border); }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .m { text-transform: capitalize; }
  .cat { display: inline-flex; align-items: center; gap: 7px; }
  .cat i { width: 9px; height: 9px; border-radius: 3px; }
</style>
