<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../components/Icon.svelte";
  import TxnDialog from "../components/TxnDialog.svelte";
  import RecurringDialog from "../components/RecurringDialog.svelte";
  import Overview from "../components/finance/Overview.svelte";
  import Operations from "../components/finance/Operations.svelte";
  import Monthly from "../components/finance/Monthly.svelte";
  import Stats from "../components/finance/Stats.svelte";
  import Categories from "../components/finance/Categories.svelte";
  import { app, guard } from "../lib/app.svelte";
  import { listFinCategories, listRecurring, listTxns } from "../lib/db/finance";
  import { addMonths, monthItems, monthLabel, monthOf, type FinCategory, type Recurring, type Txn, type TxnKind } from "../lib/finance/finance";
  import { today as todayOf } from "../lib/dates";
  import type { IconName } from "../lib/ui/iconNames";

  // Finance: incomes, expenses, transfers, monthly items, categories and
  // budgets, with statistics over time. Amounts stay on this computer.
  type Tab = "overview" | "ops" | "monthly" | "stats" | "categories";
  const TABS: { id: Tab; label: string; icon: IconName }[] = [
    { id: "overview", label: "Aperçu", icon: "layout-dashboard" },
    { id: "ops", label: "Opérations", icon: "list" },
    { id: "monthly", label: "Mensuel", icon: "repeat" },
    { id: "stats", label: "Statistiques", icon: "chart-column" },
    { id: "categories", label: "Catégories", icon: "tag" },
  ];
  const KEY = "lifeos.finance.tab";
  const savedTab = (): Tab => {
    try { const v = localStorage.getItem(KEY); return TABS.some((t) => t.id === v) ? (v as Tab) : "overview"; } catch { return "overview"; }
  };

  let tab = $state<Tab>(savedTab());
  $effect(() => { try { localStorage.setItem(KEY, tab); } catch { /* private storage */ } });
  const today = todayOf();
  const thisMonth = monthOf(today);
  let month = $state(thisMonth);
  let categories = $state<FinCategory[]>([]);
  let recurring = $state<Recurring[]>([]);
  let txns = $state<Txn[]>([]);
  let loaded = $state(false);
  let opsCategory = $state("");
  let txnDialog = $state<{ txn: Txn | null; kind: TxnKind } | null>(null);
  let recDialog = $state<{ item: Recurring | null; kind: "income" | "expense" } | null>(null);

  async function load() {
    const r = await guard(() => Promise.all([listFinCategories(), listRecurring(), listTxns()]));
    if (r) {
      [categories, recurring, txns] = r;
      app.financeCategories = categories.map((c) => c.name);
    }
    loaded = true;
  }
  onMount(load);
  // Operations noted from the command bar (/depense…).
  let seen = app.financeVersion;
  $effect(() => {
    if (app.financeVersion !== seen) { seen = app.financeVersion; load(); }
  });

  const items = $derived(monthItems(month, txns, recurring, today));
  const prevItems = $derived(monthItems(addMonths(month, -1), txns, recurring, today));

  function openRecurring(id: string) {
    const item = recurring.find((r) => r.id === id);
    if (item) recDialog = { item, kind: item.kind };
  }
  function pickCategory(id: string | null) {
    if (id === "__other__") return;
    opsCategory = id ?? "__none__";
    tab = "ops";
  }
</script>

<div class="finance">
  <div class="toolbar glass">
    <h2><Icon name="wallet" size={18} /> Finance</h2>
    <nav class="tabs" aria-label="Sections">
      {#each TABS as t (t.id)}
        <button class:on={tab === t.id} aria-current={tab === t.id ? "page" : undefined} onclick={() => (tab = t.id)}>
          <Icon name={t.icon} size={14} /> {t.label}
        </button>
      {/each}
    </nav>
    <span class="grow"></span>
    {#if tab !== "categories"}
      <div class="month">
        <button class="icon" aria-label="Mois précédent" onclick={() => (month = addMonths(month, -1))}><Icon name="chevron-left" size={16} /></button>
        <span class="mlabel">{monthLabel(month)}</span>
        <button class="icon" aria-label="Mois suivant" onclick={() => (month = addMonths(month, 1))}><Icon name="chevron-right" size={16} /></button>
        {#if month !== thisMonth}<button class="today" onclick={() => (month = thisMonth)}>Ce mois</button>{/if}
      </div>
    {/if}
    <button class="primary" onclick={() => (txnDialog = { txn: null, kind: "expense" })}><Icon name="plus" size={15} /> Opération</button>
  </div>

  <div class="body">
    {#if !loaded}
      <p class="loading">Chargement…</p>
    {:else}
      {#key tab}
        <div class="page anim-fade">
          {#if tab === "overview"}
            <Overview {month} {items} {prevItems} {categories} {recurring}
              onedit={(t) => (txnDialog = { txn: t, kind: t.kind })} onrecurring={openRecurring} onpick={pickCategory} ongo={(t) => (tab = t)} />
          {:else if tab === "ops"}
            <Operations {items} {categories} bind:category={opsCategory}
              onedit={(t) => (txnDialog = { txn: t, kind: t.kind })} onrecurring={openRecurring} onchanged={load} />
          {:else if tab === "monthly"}
            <Monthly {recurring} {categories} {month} onedit={(r) => (recDialog = { item: r, kind: r.kind })} onadd={(k) => (recDialog = { item: null, kind: k })} />
          {:else if tab === "stats"}
            <Stats {month} {txns} {recurring} {categories} {today} />
          {:else}
            <Categories {categories} {txns} items={monthItems(thisMonth, txns, recurring, today)} onchanged={load} />
          {/if}
        </div>
      {/key}
      <p class="privacy"><Icon name="lock" size={12} /> Tes montants restent sur cet ordinateur (base locale), rien n'est envoyé.</p>
    {/if}
  </div>
</div>

{#if txnDialog}
  <TxnDialog txn={txnDialog.txn} kind={txnDialog.kind} {categories} history={txns} onclose={() => (txnDialog = null)} onsaved={load} />
{/if}
{#if recDialog}
  <RecurringDialog item={recDialog.item} kind={recDialog.kind} {categories} onclose={() => (recDialog = null)} onsaved={load} />
{/if}

<style>
  .finance { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: 1400px; width: 100%; margin: 0 auto; }
  .toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 8px 10px; border-radius: var(--radius); }
  h2 { display: inline-flex; align-items: center; gap: 8px; margin: 0 6px 0 4px; font-size: 18px; font-weight: 600; }
  .grow { flex: 1; }
  button { font: inherit; cursor: pointer; }
  .tabs { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--surface); border: 1px solid var(--border); }
  .tabs button { display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent; color: var(--text-muted); padding: 5px 11px; border-radius: 7px; font-size: 13px; }
  .tabs button:hover { color: var(--text); }
  .tabs button.on { background: var(--surface-strong); color: var(--text); box-shadow: var(--pill-shadow, none); }
  .month { display: flex; align-items: center; gap: 4px; }
  .mlabel { min-width: 130px; text-align: center; font-weight: 600; font-size: 14px; text-transform: capitalize; }
  .icon { display: inline-flex; padding: 5px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--text); }
  .icon:hover, .today:hover { border-color: var(--accent); }
  .today { padding: 5px 10px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 13px; }
  .primary { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 8px; border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 14px; }
  .body { flex: 1; min-height: 0; overflow: auto; padding-bottom: 8px; }
  .page { display: flex; flex-direction: column; }
  .loading { color: var(--text-muted); padding: 20px; }
  .privacy { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 16px 0 0; font-size: 11px; color: var(--text-muted); }
</style>
