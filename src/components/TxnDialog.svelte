<script lang="ts">
  import { focusOnMount } from "../lib/ui/focus";
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { guard, say } from "../lib/app.svelte";
  import { addFinCategory, addTxn, deleteTxns, updateTxn } from "../lib/db/finance";
  import { formatEuros, labelMemory, parseEuros, type FinCategory, type Txn, type TxnKind } from "../lib/finance/finance";
  import { portal } from "../lib/ui/portal";
  import { today } from "../lib/dates";

  // Add or edit one operation: expense, income or transfer. A label typed
  // before brings back its category.
  let { txn = null, kind: startKind = "expense", categories, history, onclose, onsaved }: {
    txn?: Txn | null;
    kind?: TxnKind;
    categories: FinCategory[];
    /** Earlier operations, for label suggestions. */
    history: Txn[];
    onclose: () => void;
    onsaved: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const init = txn;
  // svelte-ignore state_referenced_locally
  let kind = $state<TxnKind>(init?.kind ?? startKind);
  let amount = $state(init ? (init.amountCents / 100).toFixed(2).replace(".", ",") : "");
  let label = $state(init?.label ?? "");
  let categoryId = $state(init?.categoryId ?? "");
  let day = $state(init?.day ?? today());
  let note = $state(init?.note ?? "");
  let newCat = $state<string | null>(null);
  let amountEl: HTMLInputElement | undefined = $state();
  let localCats = $state<FinCategory[]>([]);

  onMount(() => amountEl?.focus());

  const KINDS: { v: TxnKind; label: string; icon: "arrow-up-right" | "arrow-down-left" | "arrow-left-right" }[] = [
    { v: "expense", label: "Dépense", icon: "arrow-up-right" },
    { v: "income", label: "Revenu", icon: "arrow-down-left" },
    { v: "transfer", label: "Virement", icon: "arrow-left-right" },
  ];

  const allCats = $derived([...categories, ...localCats]);
  const catKind = $derived(kind === "income" ? "income" : "expense");
  const catOptions = $derived([
    { value: "", label: "Sans catégorie" },
    ...allCats.filter((c) => c.kind === catKind).map((c) => ({ value: c.id, label: c.name, color: c.color })),
  ]);
  const memory = $derived(labelMemory(history));
  const suggestions = $derived.by(() => {
    const q = label.trim().toLowerCase();
    return memory.filter((m) => m.kind === kind && (!q || (m.label.toLowerCase().includes(q) && m.label.toLowerCase() !== q))).slice(0, 6);
  });
  const parsed = $derived(parseEuros(amount));

  // A category of the other kind makes no sense after switching.
  $effect(() => {
    if (categoryId && !allCats.some((c) => c.id === categoryId && c.kind === catKind)) categoryId = "";
  });

  function pick(m: (typeof memory)[number]) {
    label = m.label;
    if (!categoryId && m.categoryId) categoryId = m.categoryId;
  }

  /** Same label as before and no category yet: take its category. */
  function recall() {
    const m = memory.find((x) => x.label.toLowerCase() === label.trim().toLowerCase() && x.kind === kind);
    if (m && !categoryId && m.categoryId) categoryId = m.categoryId;
  }

  async function createCat() {
    const name = (newCat ?? "").trim();
    if (!name) { newCat = null; return; }
    const k = catKind;
    const id = await guard(() => addFinCategory(name, k));
    if (id) {
      localCats = [...localCats, { id, name, color: "#9a9ca3", kind: k, budgetCents: null }];
      categoryId = id;
    }
    newCat = null;
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (parsed === null) { say("Montant non compris (ex. 12,50).", "error"); return; }
    if (!day) { say("Choisis une date.", "error"); return; }
    const input = { kind, amountCents: parsed, day, label: label.trim(), categoryId: kind === "transfer" ? null : categoryId || null, note: note.trim() || null };
    const id = init?.id;
    const ok = await guard(async () => {
      if (id) await updateTxn(id, input);
      else await addTxn(input);
      return true;
    });
    if (ok) {
      say(`${KINDS.find((k) => k.v === kind)!.label} ${id ? "modifiée" : "notée"} : ${formatEuros(parsed)}${input.label ? ` · ${input.label}` : ""}`, "ok");
      onsaved();
      onclose();
    }
  }

  async function remove() {
    if (!init) return;
    const id = init.id;
    const ok = await guard(async () => { await deleteTxns([id]); return true; });
    if (ok) { say("Opération supprimée.", "ok"); onsaved(); onclose(); }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="txn-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={save}>
      <h2 id="txn-title">{init ? "Modifier l'opération" : "Nouvelle opération"}</h2>

      <div class="seg" role="radiogroup" aria-label="Type">
        {#each KINDS as k (k.v)}
          <button type="button" role="radio" aria-checked={kind === k.v} class:on={kind === k.v} onclick={() => (kind = k.v)}>
            <Icon name={k.icon} size={14} /> {k.label}
          </button>
        {/each}
      </div>

      <div class="row">
        <label class="field amount">
          <span class="label">Montant</span>
          <span class="money"><input bind:this={amountEl} bind:value={amount} inputmode="decimal" placeholder="0,00" autocomplete="off" /><em>€</em></span>
        </label>
        <label class="field narrow"><span class="label">Date</span><input type="date" bind:value={day} /></label>
      </div>

      <label class="field">
        <span class="label">{kind === "transfer" ? "Vers" : "Libellé"}</span>
        <input bind:value={label} onblur={recall} autocomplete="off"
          placeholder={kind === "expense" ? "ex. Courses Carrefour" : kind === "income" ? "ex. Salaire, remboursement" : "ex. Livret A, compte commun"} />
      </label>
      {#if suggestions.length}
        <div class="sugg">
          {#each suggestions as m (m.label)}<button type="button" onclick={() => pick(m)}>{m.label}</button>{/each}
        </div>
      {/if}

      {#if kind !== "transfer"}
        <div class="field">
          <span class="label">Catégorie</span>
          <div class="catrow">
            <Select label="Catégorie" bind:value={categoryId} options={catOptions} />
            {#if newCat === null}
              <button type="button" class="ghost" onclick={() => (newCat = "")}><Icon name="plus" size={14} /> Nouvelle</button>
            {:else}
              <input class="newcat" bind:value={newCat} placeholder="Nom" use:focusOnMount
                onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); createCat(); } else if (e.key === "Escape") { e.stopPropagation(); newCat = null; } }} />
              <button type="button" class="ghost" onclick={createCat}><Icon name="check" size={14} /></button>
            {/if}
          </div>
        </div>
      {:else}
        <p class="hint">Un virement (épargne, autre compte…) sort de ton budget du mois sans être une dépense.</p>
      {/if}

      <label class="field"><span class="label">Note <small>(facultatif)</small></span><input bind:value={note} autocomplete="off" /></label>

      <div class="actions">
        {#if init}<button type="button" class="danger" onclick={remove}><Icon name="trash-2" size={14} /> Supprimer</button>{/if}
        <span class="grow"></span>
        <button type="button" onclick={onclose}>Annuler</button>
        <button type="submit" class="primary" disabled={parsed === null}><Icon name="check" size={14} /> Enregistrer</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 8vh; }
  .dialog { width: min(480px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 86vh; overflow: auto; }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 6px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0; }
  .label small { font-size: 11px; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  .field.narrow { flex: 0 0 170px; }
  .field :global(.select) { display: flex; flex: 1; min-width: 0; }
  .field :global(.trigger) { padding: 8px 11px; }
  .row { display: flex; gap: 10px; }
  input { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 11px; color: var(--text); font: inherit; outline: none; min-width: 0; }
  input:focus { border-color: var(--accent); }
  .money { position: relative; display: flex; }
  .money input { flex: 1; font-size: 20px; font-weight: 600; padding-right: 30px; font-variant-numeric: tabular-nums; }
  .money em { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); font-style: normal; color: var(--text-muted); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: none; background: transparent; color: var(--text-muted); padding: 8px; font: inherit; cursor: pointer; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .sugg { display: flex; flex-wrap: wrap; gap: 6px; }
  .sugg button { padding: 3px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); font: inherit; font-size: 12px; cursor: pointer; }
  .sugg button:hover { color: var(--text); border-color: var(--accent); }
  .catrow { display: flex; gap: 8px; align-items: center; }
  .newcat { flex: 1; }
  .ghost { display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; background: var(--surface); border: 1px solid var(--border); color: var(--text-muted); border-radius: 8px; padding: 7px 10px; font: inherit; font-size: 13px; cursor: pointer; }
  .ghost:hover { color: var(--text); border-color: var(--accent); }
  .hint { margin: 2px 0; color: var(--text-muted); font-size: 12px; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .grow { flex: 1; }
  .actions button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px; }
  .actions .primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); font-weight: 600; }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .danger { color: var(--error) !important; }
</style>
