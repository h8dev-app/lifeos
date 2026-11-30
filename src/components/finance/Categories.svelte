<script lang="ts">
  import Icon from "../Icon.svelte";
  import { guard, say } from "../../lib/app.svelte";
  import { addFinCategory, deleteFinCategory, updateFinCategory } from "../../lib/db/finance";
  import { FIN_COLORS, formatEuros, parseEuros, type FinCategory, type Txn } from "../../lib/finance/finance";
  import { portal } from "../../lib/ui/portal";

  // Create, rename, recolour, delete categories; monthly budget per expense category.
  let { categories, txns, items, onchanged }: {
    categories: FinCategory[];
    /** All operations (counts). */
    txns: Txn[];
    /** This month's items (spent so far). */
    items: Txn[];
    onchanged: () => void;
  } = $props();

  let adding = $state<{ expense: string; income: string }>({ expense: "", income: "" });
  /** Colour picker: which category, and where (fixed, above every panel). */
  let palette = $state<{ id: string; top: number; left: number } | null>(null);
  function openPalette(c: FinCategory, e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    palette = palette?.id === c.id ? null : { id: c.id, top: Math.min(r.bottom + 6, window.innerHeight - 90), left: Math.max(8, r.left - 6) };
  }
  function closeOutside(e: Event) {
    const t = e.target as HTMLElement;
    if (palette && !t.closest(".palette, .swatch")) palette = null;
  }
  let confirmId = $state<string | null>(null);

  const count = (id: string) => txns.filter((t) => t.categoryId === id).length;
  const spent = (id: string) => items.filter((t) => t.categoryId === id).reduce((n, t) => n + t.amountCents, 0);

  async function save(c: FinCategory, patch: Partial<FinCategory>) {
    const next = { ...c, ...patch };
    if (!next.name.trim()) { say("Le nom ne peut pas être vide.", "error"); onchanged(); return; }
    if (await guard(async () => { await updateFinCategory(next); return true; })) onchanged();
  }

  function rename(c: FinCategory, e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value.trim();
    if (v && v !== c.name) save(c, { name: v });
  }

  function setBudget(c: FinCategory, e: Event) {
    const raw = (e.currentTarget as HTMLInputElement).value.trim();
    const cents = raw ? parseEuros(raw) : null;
    if (raw && cents === null) { say("Budget non compris (ex. 250).", "error"); return; }
    if (cents !== c.budgetCents) save(c, { budgetCents: cents });
  }

  async function add(kind: "expense" | "income") {
    const name = adding[kind].trim();
    if (!name) return;
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) { say(`« ${name} » existe déjà.`, "error"); return; }
    if (await guard(() => addFinCategory(name, kind))) {
      adding[kind] = "";
      onchanged();
    }
  }

  async function remove(c: FinCategory) {
    if (await guard(async () => { await deleteFinCategory(c.id); return true; })) {
      say(`Catégorie « ${c.name} » supprimée${count(c.id) ? ` : ses opérations passent en « Sans catégorie »` : ""}.`, "ok");
      confirmId = null;
      onchanged();
    }
  }

  const blurOnEnter = (e: KeyboardEvent) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); };

  $effect(() => {
    if (!palette) return;
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  });
</script>

<div class="cols">
  {#each [{ kind: "expense" as const, title: "Catégories de dépenses" }, { kind: "income" as const, title: "Catégories de revenus" }] as col (col.kind)}
    <section class="card glass">
      <h3>{col.title}</h3>
      <div class="head" class:inc={col.kind === "income"}>
        <span></span><span>Nom</span>{#if col.kind === "expense"}<span>Budget / mois</span>{/if}<span class="r">Ce mois</span><span></span>
      </div>
      <ul>
        {#each categories.filter((c) => c.kind === col.kind) as c (c.id)}
          <li class:inc={col.kind === "income"}>
            <button class="swatch" style:background={c.color} aria-label="Couleur de {c.name}" aria-expanded={palette?.id === c.id}
              onclick={(e) => openPalette(c, e)}></button>
            <input class="name" value={c.name} onchange={(e) => rename(c, e)} onkeydown={blurOnEnter} aria-label="Nom" />
            {#if col.kind === "expense"}
              <span class="budget">
                <input value={c.budgetCents ? (c.budgetCents / 100).toString().replace(".", ",") : ""} placeholder="—" inputmode="decimal"
                  onchange={(e) => setBudget(c, e)} onkeydown={blurOnEnter} aria-label="Budget mensuel de {c.name}" /><em>€</em>
              </span>
            {/if}
            <span class="r spent">{formatEuros(spent(c.id), true)}</span>
            {#if confirmId === c.id}
              <span class="confirm">
                <button class="danger" onclick={() => remove(c)}>Supprimer</button>
                <button onclick={() => (confirmId = null)} aria-label="Annuler"><Icon name="x" size={13} /></button>
              </span>
            {:else}
              <button class="del" title={count(c.id) ? `${count(c.id)} opération(s) passeront en « Sans catégorie »` : "Supprimer"}
                aria-label="Supprimer {c.name}" onclick={() => (confirmId = c.id)}><Icon name="trash-2" size={14} /></button>
            {/if}
          </li>
        {/each}
      </ul>
      <form class="new" onsubmit={(e) => { e.preventDefault(); add(col.kind); }}>
        <input bind:value={adding[col.kind]} placeholder="Nouvelle catégorie" />
        <button type="submit" disabled={!adding[col.kind].trim()}><Icon name="plus" size={14} /> Ajouter</button>
      </form>
    </section>
  {/each}
</div>
{#if palette}
  {@const c = categories.find((x) => x.id === palette?.id)}
  {#if c}
    <div class="palette glass-strong anim-drop" use:portal role="dialog" aria-label="Couleur de {c.name}" style:top="{palette.top}px" style:left="{palette.left}px">
      {#each FIN_COLORS as col (col)}
        <button style:background={col} class:on={c.color === col} aria-label="Couleur {col}"
          onclick={() => { palette = null; save(c, { color: col }); }}></button>
      {/each}
    </div>
  {/if}
{/if}
<svelte:document onscrollcapture={() => (palette = null)} />

<p class="hint">Supprimer une catégorie ne supprime aucune opération : elles passent en « Sans catégorie ».</p>

<style>
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 12px; }
  .card { border-radius: var(--radius); padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  h3 { margin: 0 0 4px; font-size: 14px; font-weight: 600; }
  .head, li { display: grid; grid-template-columns: 26px 1fr 110px 80px 72px; gap: 8px; align-items: center; }
  .head.inc, li.inc { grid-template-columns: 26px 1fr 80px 72px; }
  .head { font-size: 11px; color: var(--text-muted); padding: 0 4px; }
  .r { text-align: right; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { padding: 3px 4px; border-radius: 8px; }
  li:hover { background: var(--surface); }
  .swatch { width: 18px; height: 18px; border-radius: 5px; border: 2px solid var(--panel); box-shadow: 0 0 0 1px var(--border); cursor: pointer; padding: 0; }
  .palette { position: fixed; z-index: var(--z-popover); display: grid; grid-template-columns: repeat(4, 22px); gap: 6px; padding: 8px; border-radius: 10px; }
  .palette button { width: 22px; height: 22px; border-radius: 6px; border: 2px solid transparent; padding: 0; cursor: pointer; }
  .palette button.on { border-color: var(--text); }
  input { background: transparent; border: 1px solid transparent; border-radius: 7px; padding: 6px 8px; color: var(--text); font: inherit; font-size: 14px; outline: none; min-width: 0; }
  input:hover { border-color: var(--border); }
  input:focus { border-color: var(--accent); background: var(--surface); }
  .budget { position: relative; display: flex; }
  .budget input { width: 100%; text-align: right; padding-right: 22px; font-variant-numeric: tabular-nums; }
  .budget em { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); font-style: normal; color: var(--text-muted); font-size: 12px; }
  .spent { font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  button { font: inherit; cursor: pointer; }
  .del { justify-self: end; background: none; border: none; color: var(--text-muted); padding: 5px; border-radius: 6px; opacity: 0.5; }
  li:hover .del { opacity: 1; }
  .del:hover { color: var(--error); }
  .confirm { display: flex; gap: 4px; justify-self: end; }
  .confirm button { background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 7px; padding: 3px 7px; font-size: 12px; display: inline-flex; align-items: center; }
  .confirm .danger { color: var(--error); border-color: var(--error); }
  .new { display: flex; gap: 8px; margin-top: 6px; }
  .new input { flex: 1; background: var(--surface); border-color: var(--border); }
  .new button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 6px 12px; font-size: 13px; }
  .new button:disabled { opacity: 0.4; cursor: default; }
  .hint { margin: 10px 2px 0; font-size: 12px; color: var(--text-muted); }
</style>
