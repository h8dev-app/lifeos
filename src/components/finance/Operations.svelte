<script lang="ts">
  import Icon from "../Icon.svelte";
  import Select from "../Select.svelte";
  import { guard, say } from "../../lib/app.svelte";
  import { deleteTxns, setTxnsCategory } from "../../lib/db/finance";
  import { formatEuros, shortDay, summarize, type FinCategory, type Txn, type TxnKind } from "../../lib/finance/finance";

  // The month's operations as a table: filter by type, category or text,
  // select several to file them in a category or delete them. Monthly
  // incomes and obligations appear too (edited in "Mensuel").
  let { items, categories, category = $bindable(""), onedit, onrecurring, onchanged }: {
    items: Txn[];
    categories: FinCategory[];
    /** "" = all, "__none__" = without category, else a category id. */
    category?: string;
    onedit: (t: Txn) => void;
    onrecurring: (id: string) => void;
    onchanged: () => void;
  } = $props();

  let kind = $state<"all" | TxnKind>("all");
  let q = $state("");
  let selected = $state<Set<string>>(new Set());
  let confirmDelete = $state(false);

  const catOf = (id: string | null) => categories.find((c) => c.id === id);
  const filtered = $derived(items.filter((t) => {
    if (kind !== "all" && t.kind !== kind) return false;
    if (category === "__none__" ? t.categoryId !== null || t.kind === "transfer" : category && t.categoryId !== category) return false;
    const text = q.trim().toLowerCase();
    if (text && !`${t.label} ${t.note ?? ""} ${catOf(t.categoryId)?.name ?? ""}`.toLowerCase().includes(text)) return false;
    return true;
  }));
  const sum = $derived(summarize(filtered));
  const selectable = $derived(filtered.filter((t) => !t.recurringId));
  const allOn = $derived(selectable.length > 0 && selectable.every((t) => selected.has(t.id)));

  // Selection only keeps what is still shown.
  $effect(() => {
    const ids = new Set(selectable.map((t) => t.id));
    if ([...selected].some((id) => !ids.has(id))) selected = new Set([...selected].filter((id) => ids.has(id)));
  });

  const catFilter = $derived([
    { value: "", label: "Toutes les catégories" },
    { value: "__none__", label: "Sans catégorie" },
    ...categories.map((c) => ({ value: c.id, label: `${c.name}${c.kind === "income" ? " (revenu)" : ""}`, color: c.color })),
  ]);
  const fileTo = $derived([
    { value: "__none__", label: "Sans catégorie" },
    ...categories.map((c) => ({ value: c.id, label: `${c.name}${c.kind === "income" ? " (revenu)" : ""}`, color: c.color })),
  ]);
  const KINDS: { v: "all" | TxnKind; label: string }[] = [
    { v: "all", label: "Tout" }, { v: "expense", label: "Dépenses" }, { v: "income", label: "Revenus" }, { v: "transfer", label: "Virements" },
  ];
  const KIND_LABEL: Record<TxnKind, string> = { expense: "Dépense", income: "Revenu", transfer: "Virement" };

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    selected = next;
  }
  function toggleAll() {
    selected = allOn ? new Set() : new Set(selectable.map((t) => t.id));
  }

  async function file(value: string) {
    const ids = [...selected];
    const cat = value === "__none__" ? null : value;
    const ok = await guard(async () => { await setTxnsCategory(ids, cat); return true; });
    if (ok) {
      say(`${ids.length} opération${ids.length > 1 ? "s" : ""} classée${ids.length > 1 ? "s" : ""} dans ${catOf(cat)?.name ?? "Sans catégorie"}.`, "ok");
      selected = new Set();
      onchanged();
    }
  }

  async function remove() {
    const ids = [...selected];
    const ok = await guard(async () => { await deleteTxns(ids); return true; });
    if (ok) {
      say(`${ids.length} opération${ids.length > 1 ? "s" : ""} supprimée${ids.length > 1 ? "s" : ""}.`, "ok");
      selected = new Set();
      confirmDelete = false;
      onchanged();
    }
  }
</script>

<div class="filters glass">
  <div class="seg" role="radiogroup" aria-label="Type">
    {#each KINDS as k (k.v)}
      <button role="radio" aria-checked={kind === k.v} class:on={kind === k.v} onclick={() => (kind = k.v)}>{k.label}</button>
    {/each}
  </div>
  <Select label="Catégorie" bind:value={category} options={catFilter} />
  <label class="search"><Icon name="search" size={14} /><input bind:value={q} placeholder="Rechercher" /></label>
  <span class="grow"></span>
  <span class="totals">
    {filtered.length} opération{filtered.length > 1 ? "s" : ""}
    {#if sum.income}· <b>+{formatEuros(sum.income)}</b>{/if}
    {#if sum.expense + sum.transfer}· <b>−{formatEuros(sum.expense + sum.transfer)}</b>{/if}
  </span>
</div>

{#if selected.size}
  <div class="selbar glass anim-drop">
    <strong>{selected.size} sélectionnée{selected.size > 1 ? "s" : ""}</strong>
    <Select label="Classer dans" mode="action" placeholder="Classer dans…" options={fileTo} onchange={file} />
    {#if confirmDelete}
      <span class="warn">Supprimer {selected.size} opération{selected.size > 1 ? "s" : ""} ?</span>
      <button class="danger" onclick={remove}>Oui, supprimer</button>
      <button onclick={() => (confirmDelete = false)}>Non</button>
    {:else}
      <button class="danger" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
    {/if}
    <span class="grow"></span>
    <button onclick={() => (selected = new Set())}>Désélectionner</button>
  </div>
{/if}

<div class="table glass scrolls">
  {#if filtered.length}
    <table>
      <thead>
        <tr>
          <th class="ck"><input type="checkbox" checked={allOn} onchange={toggleAll} aria-label="Tout sélectionner" disabled={!selectable.length} /></th>
          <th class="d">Date</th>
          <th>Libellé</th>
          <th class="c">Catégorie</th>
          <th class="k">Type</th>
          <th class="a">Montant</th>
        </tr>
      </thead>
      <tbody>
        {#each filtered as t (t.id)}
          {@const c = catOf(t.categoryId)}
          <tr class:sel={selected.has(t.id)} class:planned={t.upcoming} onclick={() => (t.recurringId ? onrecurring(t.recurringId) : onedit(t))}>
            <td class="ck" onclick={(e) => e.stopPropagation()}>
              {#if !t.recurringId}
                <input type="checkbox" checked={selected.has(t.id)} onchange={() => toggle(t.id)} aria-label="Sélectionner {t.label}" />
              {/if}
            </td>
            <td class="d">{shortDay(t.day)}</td>
            <td class="l">
              <span class="lbl">{t.label || (t.kind === "transfer" ? "Virement" : "Sans libellé")}</span>
              {#if t.recurringId}<span class="tag"><Icon name="repeat" size={11} /> mensuel</span>{/if}
              {#if t.upcoming}<span class="tag">à venir</span>{/if}
              {#if t.note}<span class="note">{t.note}</span>{/if}
            </td>
            <td class="c">
              {#if t.kind === "transfer"}<span class="muted">—</span>
              {:else if c}<span class="cat"><i style:background={c.color}></i>{c.name}</span>
              {:else}<span class="muted">Sans catégorie</span>{/if}
            </td>
            <td class="k">{KIND_LABEL[t.kind]}</td>
            <td class="a">{t.kind === "income" ? "+" : "−"}{formatEuros(t.amountCents)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="empty">{items.length ? "Aucune opération ne correspond aux filtres." : "Aucune opération ce mois-ci."}</p>
  {/if}
</div>

<style>
  .filters, .selbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-radius: var(--radius); }
  .selbar { margin-top: 8px; border: 1px solid var(--accent); }
  .grow { flex: 1; }
  button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 6px 12px; cursor: pointer; font: inherit; font-size: 13px; }
  button:hover { border-color: var(--accent); }
  .danger { color: var(--error); }
  .warn { font-size: 13px; color: var(--error); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { border: none; border-radius: 0; background: transparent; color: var(--text-muted); }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .search { display: flex; align-items: center; gap: 6px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text-muted); }
  .search input { border: none; background: transparent; color: var(--text); font: inherit; font-size: 13px; padding: 6px 0; outline: none; width: 160px; }
  .totals { font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .totals b { color: var(--text); font-weight: 600; }
  .table { margin-top: 8px; border-radius: var(--radius); overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { position: sticky; top: 0; text-align: left; font-weight: 600; font-size: 12px; color: var(--text-muted); padding: 10px 12px; background: var(--popup); border-bottom: 1px solid var(--border); z-index: 1; }
  td { padding: 9px 12px; border-bottom: 1px solid var(--border); vertical-align: middle; }
  tbody tr { cursor: pointer; transition: background-color var(--dur-fast) var(--ease); }
  tbody tr:hover { background: var(--surface); }
  tbody tr.sel { background: var(--accent-faint); }
  tr.planned td { color: var(--text-muted); }
  .ck { width: 36px; }
  .ck input { accent-color: var(--accent); cursor: pointer; }
  .d { width: 80px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .l { min-width: 220px; }
  .lbl { margin-right: 6px; }
  .note { display: block; font-size: 12px; color: var(--text-muted); margin-top: 2px; }
  .c { width: 190px; }
  .k { width: 100px; color: var(--text-muted); }
  .a { width: 130px; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th.a { text-align: right; }
  .cat { display: inline-flex; align-items: center; gap: 7px; }
  .cat i { width: 9px; height: 9px; border-radius: 3px; }
  .muted { color: var(--text-muted); }
  .tag { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--surface-strong); color: var(--text-muted); margin-right: 4px; }
  .empty { margin: 0; padding: 40px; text-align: center; color: var(--text-muted); }
</style>
