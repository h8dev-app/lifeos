<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { guard, say } from "../lib/app.svelte";
  import { addRecurring, deleteRecurring, updateRecurring } from "../lib/db/finance";
  import { addMonths, formatEuros, monthLabel, monthOf, parseEuros, type FinCategory, type Recurring } from "../lib/finance/finance";
  import { portal } from "../lib/ui/portal";
  import { today } from "../lib/dates";

  // A monthly income (salary, grant…) or obligation (rent, phone, insurance…):
  // counted every month on its day, from its first month to its last.
  let { item = null, kind: startKind = "expense", categories, onclose, onsaved }: {
    item?: Recurring | null;
    kind?: "income" | "expense";
    categories: FinCategory[];
    onclose: () => void;
    onsaved: () => void;
  } = $props();

  const thisMonth = monthOf(today());
  // svelte-ignore state_referenced_locally
  const init = item;
  // svelte-ignore state_referenced_locally
  let kind = $state<"income" | "expense">(init?.kind ?? startKind);
  let label = $state(init?.label ?? "");
  let amount = $state(init ? (init.amountCents / 100).toFixed(2).replace(".", ",") : "");
  let categoryId = $state(init?.categoryId ?? "");
  let dayOfMonth = $state(String(init?.dayOfMonth ?? 1));
  let startMonth = $state(init?.startMonth ?? thisMonth);
  let endMonth = $state(init?.endMonth ?? "");
  let labelEl: HTMLInputElement | undefined = $state();

  onMount(() => labelEl?.focus());

  const parsed = $derived(parseEuros(amount));
  const catOptions = $derived([
    { value: "", label: "Sans catégorie" },
    ...categories.filter((c) => c.kind === kind).map((c) => ({ value: c.id, label: c.name, color: c.color })),
  ]);
  $effect(() => {
    if (categoryId && !categories.some((c) => c.id === categoryId && c.kind === kind)) categoryId = "";
  });
  const months = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => addMonths(thisMonth, from + i)).map((m) => ({ value: m, label: monthLabel(m) }));
  // The start can be any month; offer two years back (and keep an older saved one).
  const startOptions = $derived.by(() => {
    const opts = months(-24, 12);
    return opts.some((o) => o.value === startMonth) ? opts : [{ value: startMonth, label: monthLabel(startMonth) }, ...opts];
  });
  const endOptions = $derived([
    { value: "", label: "Sans fin" },
    ...months(-24, 36).filter((o) => o.value >= startMonth),
  ]);
  const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: i === 30 ? "31 (ou dernier jour)" : String(i + 1) }));

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!label.trim()) { say("Donne un nom (ex. Loyer, Salaire).", "error"); return; }
    if (parsed === null) { say("Montant non compris (ex. 450 ou 12,99).", "error"); return; }
    const input = {
      kind, label: label.trim(), amountCents: parsed, categoryId: categoryId || null,
      dayOfMonth: Number(dayOfMonth), startMonth, endMonth: endMonth && endMonth >= startMonth ? endMonth : null,
    };
    const id = init?.id;
    const ok = await guard(async () => {
      if (id) await updateRecurring(id, input);
      else await addRecurring(input);
      return true;
    });
    if (ok) {
      say(`${kind === "income" ? "Revenu mensuel" : "Obligation"} ${id ? "modifié(e)" : "ajouté(e)"} : ${input.label}, ${formatEuros(parsed)}/mois`, "ok");
      onsaved();
      onclose();
    }
  }

  let confirmDelete = $state(false);
  async function remove() {
    if (!init) return;
    const id = init.id;
    const ok = await guard(async () => { await deleteRecurring(id); return true; });
    if (ok) { say("Supprimé.", "ok"); onsaved(); onclose(); }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="rec-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={save}>
      <h2 id="rec-title">{init ? "Modifier" : "Ajouter"} {kind === "income" ? "un revenu mensuel" : "une obligation mensuelle"}</h2>

      <div class="seg" role="radiogroup" aria-label="Type">
        <button type="button" role="radio" aria-checked={kind === "income"} class:on={kind === "income"} onclick={() => (kind = "income")}>
          <Icon name="arrow-down-left" size={14} /> Revenu
        </button>
        <button type="button" role="radio" aria-checked={kind === "expense"} class:on={kind === "expense"} onclick={() => (kind = "expense")}>
          <Icon name="arrow-up-right" size={14} /> Obligation
        </button>
      </div>

      <label class="field"><span class="label">Nom</span>
        <input bind:this={labelEl} bind:value={label} autocomplete="off" placeholder={kind === "income" ? "ex. Salaire, bourse, APL" : "ex. Loyer, forfait, assurance, Netflix"} />
      </label>
      <div class="row">
        <label class="field"><span class="label">Montant par mois</span>
          <span class="money"><input bind:value={amount} inputmode="decimal" placeholder="0,00" autocomplete="off" /><em>€</em></span>
        </label>
        <div class="field narrow"><span class="label">Jour du mois</span><Select label="Jour du mois" bind:value={dayOfMonth} options={DAYS} /></div>
      </div>
      <div class="field"><span class="label">Catégorie</span><Select label="Catégorie" bind:value={categoryId} options={catOptions} /></div>
      <div class="row">
        <div class="field"><span class="label">À partir de</span><Select label="À partir de" bind:value={startMonth} options={startOptions} /></div>
        <div class="field"><span class="label">Jusqu'à</span><Select label="Jusqu'à" bind:value={endMonth} options={endOptions} /></div>
      </div>
      <p class="hint">
        Compté chaque mois à son jour, sans rien saisir : « à venir » tant que le jour n'est pas passé.
        Pour l'arrêter sans effacer les mois passés, choisis « Jusqu'à ».
      </p>

      {#if confirmDelete}
        <div class="confirm">
          <Icon name="circle-alert" size={16} />
          <span>Supprimer l'efface aussi des mois passés (stats). Pour juste l'arrêter, choisis plutôt « Jusqu'à ».</span>
          <button type="button" class="danger" onclick={remove}>Supprimer quand même</button>
        </div>
      {/if}

      <div class="actions">
        {#if init && !confirmDelete}<button type="button" class="danger" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>{/if}
        <span class="grow"></span>
        <button type="button" onclick={onclose}>Annuler</button>
        <button type="submit" class="primary" disabled={parsed === null || !label.trim()}><Icon name="check" size={14} /> Enregistrer</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 10; background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 8vh; }
  .dialog { width: min(500px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 86vh; overflow: auto; }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { margin: 0 0 6px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  .field.narrow { flex: 0 0 170px; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 8px 11px; }
  .row { display: flex; gap: 10px; }
  input { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 11px; color: var(--text); font: inherit; outline: none; min-width: 0; }
  input:focus { border-color: var(--accent); }
  .money { position: relative; display: flex; }
  .money input { flex: 1; font-weight: 600; padding-right: 30px; font-variant-numeric: tabular-nums; }
  .money em { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); font-style: normal; color: var(--text-muted); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: none; background: transparent; color: var(--text-muted); padding: 8px; font: inherit; cursor: pointer; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .hint { margin: 2px 0; color: var(--text-muted); font-size: 12px; line-height: 1.45; }
  .confirm { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 9px; border: 1px solid var(--error); font-size: 13px; }
  .confirm button { flex-shrink: 0; background: var(--surface); border: 1px solid var(--error); border-radius: 8px; padding: 6px 10px; font: inherit; font-size: 13px; cursor: pointer; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .grow { flex: 1; }
  .actions button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px; }
  .actions .primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); font-weight: 600; }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .danger { color: var(--error) !important; }
</style>
