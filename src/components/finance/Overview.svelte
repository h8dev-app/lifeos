<script lang="ts">
  import Icon from "../Icon.svelte";
  import Kpi from "./Kpi.svelte";
  import Donut from "../charts/Donut.svelte";
  import {
    budgets, byCategory, change, formatEuros, monthlyFree, monthLabel, addMonths, shortDay, summarize,
    type FinCategory, type Recurring, type Txn,
  } from "../../lib/finance/finance";

  // The month at a glance: what came in, what went out, what is left,
  // where it went, the budgets, the obligations and the last operations.
  let { month, items, prevItems, categories, recurring, onedit, onrecurring, onpick, ongo }: {
    month: string;
    items: Txn[];
    prevItems: Txn[];
    categories: FinCategory[];
    recurring: Recurring[];
    onedit: (t: Txn) => void;
    onrecurring: (id: string) => void;
    onpick: (categoryId: string | null) => void;
    ongo: (tab: "ops" | "monthly" | "categories") => void;
  } = $props();

  const s = $derived(summarize(items));
  const p = $derived(summarize(prevItems));
  const prevName = $derived(monthLabel(addMonths(month, -1), true));
  const free = $derived(monthlyFree(recurring, month));
  const donut = $derived(byCategory(items, categories));
  const budgetLines = $derived(budgets(items, categories));
  const recent = $derived(items.filter((t) => !t.recurringId).slice(0, 8));
  const monthly = $derived(items.filter((t) => t.recurringId).sort((a, b) => a.day.localeCompare(b.day)));
  const catOf = (id: string | null) => categories.find((c) => c.id === id);

  function delta(cur: number, prev: number): string {
    const c = change(cur, prev);
    return c === null ? "" : `${c > 0 ? "+" : ""}${c} % vs ${prevName}`;
  }
  const sign = (t: Txn) => (t.kind === "income" ? "+" : "−");
</script>

<div class="kpis">
  <Kpi label="Revenus" icon="arrow-down-left" value={formatEuros(s.income)} note={delta(s.income, p.income)} />
  <Kpi label="Dépenses" icon="arrow-up-right" value={formatEuros(s.expense)}
    note={s.upcoming ? `dont ${formatEuros(s.upcoming)} à venir` : delta(s.expense, p.expense)} />
  <Kpi label="Virements" icon="arrow-left-right" value={formatEuros(s.transfer)} note="épargne, autres comptes" />
  <Kpi label={s.balance < 0 ? "Déficit du mois" : "Reste du mois"} icon="piggy-bank" tone={s.balance < 0 ? "bad" : ""}
    value={formatEuros(s.balance)} note="revenus − dépenses − virements" />
  <Kpi label="Reste à vivre" icon="wallet" value={formatEuros(free)} note="revenus mensuels − obligations" />
</div>

<div class="grid">
  <section class="card glass wide">
    <header><h3>Dépenses par catégorie</h3><span class="muted">{monthLabel(month)}</span></header>
    {#if donut.length}
      <Donut rows={donut} title="Dépensé" onpick={(id) => onpick(id)} />
      <p class="hint">Clique une catégorie pour voir ses opérations.</p>
    {:else}
      <p class="empty">Aucune dépense ce mois-ci. Ajoute-en une avec le bouton <strong>Opération</strong> ou <code>/depense 12,50 courses</code>.</p>
    {/if}
  </section>

  <section class="card glass">
    <header><h3>Budgets</h3><button class="link" onclick={() => ongo("categories")}>Régler</button></header>
    {#if budgetLines.length}
      <ul class="budgets">
        {#each budgetLines as b (b.category.id)}
          <li>
            <div class="bl">
              <span class="dot" style:background={b.category.color}></span>
              <span class="name">{b.category.name}</span>
              <span class="amt">{formatEuros(b.spent, true)} / {formatEuros(b.category.budgetCents ?? 0, true)}</span>
            </div>
            <div class="meter" class:near={b.state === "near"} class:over={b.state === "over"}
              role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(b.ratio * 100)} aria-label="Budget {b.category.name}">
              <span style:width="{Math.min(100, b.ratio * 100)}%"></span>
            </div>
            {#if b.state === "over"}
              <span class="state over"><Icon name="circle-alert" size={12} /> dépassé de {formatEuros(b.spent - (b.category.budgetCents ?? 0), true)}</span>
            {:else if b.state === "near"}
              <span class="state near"><Icon name="info" size={12} /> {Math.round(b.ratio * 100)} % utilisé</span>
            {:else}
              <span class="state">reste {formatEuros((b.category.budgetCents ?? 0) - b.spent, true)}</span>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Aucun budget. Fixe un plafond mensuel par catégorie dans <button class="link" onclick={() => ongo("categories")}>Catégories</button>.</p>
    {/if}
  </section>

  <section class="card glass">
    <header><h3>Revenus et obligations du mois</h3><button class="link" onclick={() => ongo("monthly")}>Gérer</button></header>
    {#if monthly.length}
      <ul class="rows">
        {#each monthly as t (t.id)}
          <li>
            <button class="row" onclick={() => onrecurring(t.recurringId!)}>
              <span class="day">{shortDay(t.day)}</span>
              <span class="lbl">{t.label}</span>
              {#if t.upcoming}<span class="tag">à venir</span>{:else}<span class="tag done"><Icon name="check" size={11} /> passé</span>{/if}
              <span class="amt">{sign(t)}{formatEuros(t.amountCents)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Ajoute ton salaire, ton loyer, tes abonnements dans <button class="link" onclick={() => ongo("monthly")}>Mensuel</button> : ils seront comptés chaque mois.</p>
    {/if}
  </section>

  <section class="card glass wide">
    <header><h3>Dernières opérations</h3><button class="link" onclick={() => ongo("ops")}>Tout voir</button></header>
    {#if recent.length}
      <ul class="rows">
        {#each recent as t (t.id)}
          {@const c = catOf(t.categoryId)}
          <li>
            <button class="row" onclick={() => onedit(t)}>
              <span class="day">{shortDay(t.day)}</span>
              <span class="lbl">
                {#if c}<span class="dot" style:background={c.color}></span>{/if}
                {t.label || (t.kind === "transfer" ? "Virement" : c?.name ?? "Sans libellé")}
              </span>
              {#if t.kind === "transfer"}<span class="tag">virement</span>{/if}
              <span class="amt">{sign(t)}{formatEuros(t.amountCents)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Rien ce mois-ci.</p>
    {/if}
  </section>
</div>

<style>
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 12px; margin-top: 12px; }
  .card { border-radius: var(--radius); padding: 16px 18px; min-width: 0; }
  .card.wide { grid-column: span 2; }
  @media (max-width: 900px) { .card.wide { grid-column: auto; } }
  header { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
  h3 { margin: 0; font-size: 14px; font-weight: 600; flex: 1; }
  .muted { color: var(--text-muted); font-size: 12px; text-transform: capitalize; }
  .hint { margin: 8px 0 0; font-size: 12px; color: var(--text-muted); }
  .empty { margin: 0; color: var(--text-muted); font-size: 13px; line-height: 1.5; }
  code { font-family: var(--mono); color: var(--text); }
  .link { background: none; border: none; padding: 0; color: var(--accent); font: inherit; font-size: 12px; cursor: pointer; }
  .rows, .budgets { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .row {
    width: 100%; display: grid; grid-template-columns: 52px 1fr auto auto; gap: 10px; align-items: center; padding: 7px 8px;
    border: none; border-radius: 8px; background: transparent; color: var(--text); font: inherit; font-size: 13px; text-align: left; cursor: pointer;
  }
  .row:hover { background: var(--surface); }
  .day { color: var(--text-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .lbl { display: flex; align-items: center; gap: 7px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .dot { width: 8px; height: 8px; border-radius: 3px; flex-shrink: 0; }
  .amt { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
  .tag { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--surface-strong); color: var(--text-muted); }
  .budgets { gap: 12px; }
  .bl { display: flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 5px; }
  .bl .name { flex: 1; }
  .bl .amt { font-weight: 500; color: var(--text-muted); font-size: 12px; }
  .meter { height: 8px; border-radius: 4px; background: var(--surface-strong); overflow: hidden; }
  .meter span { display: block; height: 100%; border-radius: 4px; background: var(--accent); transition: width var(--dur) var(--ease); }
  .meter.near span { background: var(--warn); }
  .meter.over span { background: var(--error); }
  .state { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 11px; color: var(--text-muted); }
  .state.near { color: var(--warn); }
  .state.over { color: var(--error); }
</style>
