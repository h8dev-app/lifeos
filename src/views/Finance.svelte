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
  import Pro from "../components/finance/Pro.svelte";
  import { app, guard } from "../lib/app.svelte";
  import { listFinCategories, listRecurring, listTxns } from "../lib/db/finance";
  import { addMonths, monthItems, monthLabel, monthOf, type FinCategory, type Recurring, type Txn, type TxnKind } from "../lib/finance/finance";
  import { today as todayOf } from "../lib/dates";
  import type { IconName } from "../lib/ui/iconNames";

  // Finance: incomes, expenses, transfers, monthly items, categories and
  // budgets, with statistics over time. Amounts stay on this computer.
  type Tab = "overview" | "ops" | "monthly" | "stats" | "categories" | "pro";
  const TABS: { id: Tab; label: string; icon: IconName }[] = [
    { id: "overview", label: "Aperçu", icon: "layout-dashboard" },
    { id: "ops", label: "Opérations", icon: "list" },
    { id: "monthly", label: "Mensuel", icon: "repeat" },
    { id: "stats", label: "Statistiques", icon: "chart-column" },
    { id: "categories", label: "Catégories", icon: "tag" },
    { id: "pro", label: "Pro", icon: "briefcase" },
  ];
  const KEY = "lifeos.finance.tab";
  const savedTab = (): Tab => {
    try { const v = localStorage.getItem(KEY); return TABS.some((t) => t.id === v) ? (v as Tab) : "overview"; } catch { return "overview"; }
  };

  let tab = $state<Tab>(savedTab());
  // A tab asked from elsewhere (client form → Pro).
  $effect(() => {
    if (app.financeTab && TABS.some((t) => t.id === app.financeTab)) { tab = app.financeTab as Tab; app.financeTab = null; }
  });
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
    <nav class="ui-seg" aria-label="Sections">
      {#each TABS as t (t.id)}
        <button aria-pressed={tab === t.id} aria-current={tab === t.id ? "page" : undefined} onclick={() => (tab = t.id)}>
          <Icon name={t.icon} size={14} /> {t.label}
        </button>
      {/each}
    </nav>
    <span class="grow"></span>
    {#if tab !== "categories" && tab !== "pro"}
      <div class="month">
        {#if month !== thisMonth}<button class="ui-btn sm" onclick={() => (month = thisMonth)}>Ce mois</button>{/if}
        <button class="ui-btn icon" aria-label="Mois précédent" onclick={() => (month = addMonths(month, -1))}><Icon name="chevron-left" size={16} /></button>
        <span class="mlabel">{monthLabel(month)}</span>
        <button class="ui-btn icon" aria-label="Mois suivant" onclick={() => (month = addMonths(month, 1))}><Icon name="chevron-right" size={16} /></button>
      </div>
    {/if}
    {#if tab !== "pro"}<button class="ui-btn primary" onclick={() => (txnDialog = { txn: null, kind: "expense" })}><Icon name="plus" size={15} /> Opération</button>{/if}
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
          {:else if tab === "pro"}
            <Pro />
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
  .finance { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: var(--view-max); width: 100%; margin: 0 auto; }
  .toolbar { display: flex; align-items: center; gap: var(--sp-2); flex-wrap: wrap; padding: 6px 8px; border-radius: var(--radius); }
  .grow { flex: 1; }
  button { font: inherit; cursor: pointer; }
  .month { display: flex; align-items: center; gap: 4px; }
  .mlabel { min-width: 130px; text-align: center; font-weight: 600; font-size: var(--fs-md); text-transform: capitalize; }
  .body { flex: 1; min-height: 0; overflow: auto; padding-bottom: 8px; }
  .page { display: flex; flex-direction: column; }
  .loading { color: var(--text-muted); padding: 20px; }
  .privacy { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 16px 0 0; font-size: 11px; color: var(--text-muted); }
</style>
