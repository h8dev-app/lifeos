<script lang="ts">
  import { app, guard } from "../../lib/app.svelte";
  import { listFinCategories, listRecurring, listTxns } from "../../lib/db/finance";
  import { byCategory, formatEuros, monthItems, monthLabel, monthOf, summarize, type FinCategory, type Recurring, type Txn } from "../../lib/finance/finance";
  import { perDay } from "../../lib/dashboard/today";
  import { clock } from "../../lib/now.svelte";

  // Budget of the month: what is left (monthly obligations counted) and what
  // that leaves per day until the end of the month; spending by category.
  let data = $state<{ txns: Txn[]; rec: Recurring[]; cats: FinCategory[] } | null>(null);
  $effect(() => {
    void app.financeVersion;
    guard(() => Promise.all([listTxns(), listRecurring(), listFinCategories()])).then((r) => {
      if (r) data = { txns: r[0], rec: r[1], cats: r[2] };
    });
  });
  const month = $derived(monthOf(clock.today));
  const items = $derived(data ? monthItems(month, data.txns, data.rec, clock.today) : []);
  const s = $derived(summarize(items));
  const cats = $derived(data ? byCategory(items, data.cats, "expense", 4) : []);
  const spent = $derived(s.expense + s.transfer);
  const empty = $derived(!!data && items.length === 0);
  const monthName = $derived(monthLabel(month).split(" ")[0]);
</script>

{#if !data}
  <p class="muted">Chargement…</p>
{:else if empty}
  <p class="ui-empty"><b>Rien en {monthLabel(month)}</b>Ajoute tes revenus et dépenses dans Finance, ou <code>/depense 12 courses</code></p>
{:else}
  <button class="money" onclick={() => (app.view = "finance")} title="Ouvrir Finance">
    <span class="label">Reste en {monthName}</span>
    <span class="v" class:neg={s.balance < 0}>{formatEuros(s.balance)}</span>
    {#if s.balance > 0}<span class="s">≈ <b>{formatEuros(perDay(s.balance, clock.today))}</b> par jour jusqu'à la fin du mois</span>{/if}
    {#if spent > 0}
      <span class="stack" aria-label="Dépenses par catégorie">
        {#each cats as c (c.name)}<i style:width="{(c.cents / Math.max(spent, s.income || spent)) * 100}%" style:background={c.color}></i>{/each}
      </span>
      <span class="legend">
        {#each cats as c (c.name)}<span><i style:background={c.color}></i>{c.name} {formatEuros(c.cents, true)}</span>{/each}
      </span>
    {/if}
  </button>
{/if}

<style>
  .muted { color: var(--text-muted); font-size: var(--fs-sm); }
  code { font-family: var(--mono); }
  .money {
    width: 100%; display: flex; flex-direction: column; align-items: stretch; gap: 2px; padding: 0; border: none; background: none;
    color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  .label { font-size: var(--fs-xs); color: var(--text-muted); }
  .v { font: 600 var(--fs-2xl) / 1.1 var(--font); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .v.neg { color: var(--error); }
  .s { color: var(--text-2); font-size: var(--fs-sm); }
  .s b { color: var(--text); }
  .stack { display: flex; gap: 2px; height: 8px; margin: 12px 0 6px; border-radius: 4px; overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent); }
  .stack i { display: block; height: 100%; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--fs-2xs); color: var(--text-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .legend i { width: 7px; height: 7px; border-radius: 50%; }
</style>
