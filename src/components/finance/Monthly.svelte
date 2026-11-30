<script lang="ts">
  import Icon from "../Icon.svelte";
  import { formatEuros, monthLabel, monthlyFree, type FinCategory, type Recurring } from "../../lib/finance/finance";

  // Monthly incomes and obligations: counted every month on their day.
  // Ended ones (or ones starting later) stay listed apart.
  let { recurring, categories, month, onedit, onadd }: {
    recurring: Recurring[];
    categories: FinCategory[];
    month: string;
    onedit: (r: Recurring) => void;
    onadd: (kind: "income" | "expense") => void;
  } = $props();

  const active = (r: Recurring) => r.startMonth <= month && (!r.endMonth || month <= r.endMonth);
  const incomes = $derived(recurring.filter((r) => r.kind === "income" && active(r)));
  const obligations = $derived(recurring.filter((r) => r.kind === "expense" && active(r)));
  const others = $derived(recurring.filter((r) => !active(r)));
  const total = (list: Recurring[]) => list.reduce((n, r) => n + r.amountCents, 0);
  const inc = $derived(total(incomes));
  const obl = $derived(total(obligations));
  const free = $derived(monthlyFree(recurring, month));
  const share = $derived(inc ? Math.min(1, obl / inc) : 0);
  const catOf = (id: string | null) => categories.find((c) => c.id === id);
  const period = (r: Recurring) =>
    r.endMonth ? `${monthLabel(r.startMonth)} → ${monthLabel(r.endMonth)}` : `depuis ${monthLabel(r.startMonth)}`;
</script>

<section class="summary glass">
  <div class="figures">
    <div><span>Revenus mensuels</span><strong>{formatEuros(inc)}</strong></div>
    <div><span>Obligations</span><strong>{formatEuros(obl)}</strong></div>
    <div class:bad={free < 0}>
      <span>{#if free < 0}<Icon name="circle-alert" size={13} />{/if} Reste à vivre</span>
      <strong>{formatEuros(free)}</strong>
    </div>
  </div>
  {#if inc}
    <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(share * 100)} aria-label="Part des obligations">
      <span style:width="{share * 100}%"></span>
    </div>
    <p class="hint">
      {Math.round((obl / inc) * 100)} % de tes revenus mensuels partent en obligations{free > 0 ? ` : il te reste ${formatEuros(free, true)} par mois pour le reste.` : "."}
    </p>
  {/if}
</section>

<div class="cols">
  {#each [{ kind: "income" as const, title: "Revenus mensuels", list: incomes, add: "Ajouter un revenu", empty: "Salaire, bourse, APL, pension…" },
           { kind: "expense" as const, title: "Obligations", list: obligations, add: "Ajouter une obligation", empty: "Loyer, forfait, assurance, abonnements, crédit…" }] as col (col.kind)}
    <section class="card glass">
      <header>
        <h3>{col.title}</h3>
        <span class="sum">{formatEuros(total(col.list))}/mois</span>
      </header>
      {#if col.list.length}
        <ul>
          {#each col.list as r (r.id)}
            {@const c = catOf(r.categoryId)}
            <li>
              <button onclick={() => onedit(r)}>
                <span class="day">le {r.dayOfMonth}</span>
                <span class="lbl">
                  <strong>{r.label}</strong>
                  <small>{#if c}<i style:background={c.color}></i><span>{c.name}</span><span>·</span>{/if}<span>{period(r)}</span></small>
                </span>
                <span class="amt">{formatEuros(r.amountCents)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{col.empty}</p>
      {/if}
      <button class="add" onclick={() => onadd(col.kind)}><Icon name="plus" size={14} /> {col.add}</button>
    </section>
  {/each}
</div>

{#if others.length}
  <section class="card glass others">
    <h3>Pas en cours en {monthLabel(month)}</h3>
    <ul>
      {#each others as r (r.id)}
        <li>
          <button onclick={() => onedit(r)}>
            <span class="day">{r.kind === "income" ? "revenu" : "obligation"}</span>
            <span class="lbl"><strong>{r.label}</strong><small>{period(r)}</small></span>
            <span class="amt">{formatEuros(r.amountCents)}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .summary { border-radius: var(--radius); padding: 16px 18px; }
  .figures { display: flex; gap: 32px; flex-wrap: wrap; }
  .figures div { display: flex; flex-direction: column; gap: 3px; }
  .figures span { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--text-muted); }
  .figures strong { font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .figures .bad span { color: var(--error); }
  .meter { height: 8px; border-radius: 4px; background: var(--surface-strong); overflow: hidden; margin-top: 14px; }
  .meter span { display: block; height: 100%; border-radius: 4px; background: var(--accent); }
  .hint { margin: 8px 0 0; font-size: 12px; color: var(--text-muted); }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 12px; margin-top: 12px; }
  .card { border-radius: var(--radius); padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  header { display: flex; align-items: baseline; gap: 10px; }
  h3 { margin: 0; font-size: 14px; font-weight: 600; flex: 1; }
  .sum { font-weight: 600; font-variant-numeric: tabular-nums; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  li button {
    width: 100%; display: grid; grid-template-columns: 70px 1fr auto; gap: 10px; align-items: center; padding: 8px;
    border: none; border-radius: 8px; background: transparent; color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  li button:hover { background: var(--surface); }
  .day { font-size: 12px; color: var(--text-muted); }
  .lbl { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lbl strong { font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lbl small { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--text-muted); }
  .lbl i { width: 8px; height: 8px; border-radius: 3px; }
  .amt { font-weight: 600; font-variant-numeric: tabular-nums; }
  .empty { margin: 0; color: var(--text-muted); font-size: 13px; }
  .add {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 6px 12px; border-radius: 8px;
    border: 1px dashed var(--border); background: transparent; color: var(--text-muted); font: inherit; font-size: 13px; cursor: pointer;
  }
  .add:hover { color: var(--text); border-color: var(--accent); }
  .others { margin-top: 12px; }
  .others li button { opacity: 0.7; }
</style>
