<script lang="ts">
  import Icon from "../Icon.svelte";
  import Select from "../Select.svelte";
  import LinkPicker from "../links/LinkPicker.svelte";
  import { app, done, say } from "../../lib/app.svelte";
  import { portal } from "../../lib/ui/portal";
  import { focusOnMount } from "../../lib/ui/focus";
  import { addDoc, deleteDoc, restoreDoc, updateDoc } from "../../lib/db/pro";
  import { formatEuros, parseEuros } from "../../lib/finance/finance";
  import { linkIndex } from "../../lib/links/index";
  import type { LinkItem } from "../../lib/links/links";
  import { defaultDue, lineTotal, linesTotal, type DocKind, type DocLine, type ProDoc } from "../../lib/pro/pro";
  import { editText, normalizeCell, parseNumber, rowAddress } from "../../lib/tables/tables";
  import { listColumns, listRows } from "../../lib/db/tables";
  import { savePdf } from "../../lib/pro/save";
  import { today } from "../../lib/dates";

  // A quote or an invoice: client (typed, or a client form of Tableaux),
  // what it is for, amount, dates, project. Numbered on creation.
  let { doc = null, kind: startKind = "invoice", start = null, onclose, onsaved }: {
    doc?: ProDoc | null;
    kind?: DocKind;
    /** Prefill (invoice from a quote, document from a client form). */
    start?: Partial<ProDoc> | null;
    onclose: () => void;
    onsaved: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const init = doc ?? start;
  // svelte-ignore state_referenced_locally
  let kind = $state<DocKind>(doc?.kind ?? start?.kind ?? startKind);
  // svelte-ignore state_referenced_locally
  let client = $state(init?.client ?? "");
  // svelte-ignore state_referenced_locally
  let rowId = $state<string | null>(init?.rowId ?? null);
  // svelte-ignore state_referenced_locally
  let title = $state(init?.title ?? "");
  // svelte-ignore state_referenced_locally
  let amount = $state(init?.amountCents ? (init.amountCents / 100).toFixed(2).replace(".", ",").replace(",00", "") : "");
  // svelte-ignore state_referenced_locally
  let issued = $state(editText("date", init?.issuedOn ?? today()));
  // svelte-ignore state_referenced_locally
  let due = $state(init?.dueOn ? editText("date", init.dueOn) : "");
  // svelte-ignore state_referenced_locally
  let projectId = $state(init?.projectId ?? "");
  // svelte-ignore state_referenced_locally
  let note = $state(init?.note ?? "");
  // svelte-ignore state_referenced_locally
  let clientAddress = $state(init?.clientAddress ?? "");
  // Detailed lines (as typed: "1 000", "12"); empty: one amount.
  // svelte-ignore state_referenced_locally
  let lines = $state((init?.lines ?? []).map((l) => ({ label: l.label, qty: String(l.qty).replace(".", ","), unit: (l.unitCents / 100).toFixed(2).replace(".", ",") })));
  let confirmDelete = $state(false);
  let picking = $state<DOMRect | null>(null);
  let items = $state<LinkItem[]>([]);

  const parsedLines = $derived<DocLine[]>(lines.map((l) => ({ label: l.label.trim(), qty: parseNumber(l.qty) ?? 0, unitCents: parseEuros(l.unit) ?? 0 })));
  const cents = $derived(lines.length ? linesTotal(parsedLines) : parseEuros(amount));
  function detail() {
    lines = [{ label: title.trim() || "Prestation", qty: "1", unit: amount.trim() || "" }];
  }
  const issuedDay = $derived(normalizeCell("date", issued));
  const dueDay = $derived(due.trim() ? normalizeCell("date", due) : "");
  const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const valid = $derived(cents !== null && cents > 0 && isDay(issuedDay) && (!due.trim() || isDay(dueDay)) && (client.trim() || title.trim()));
  const rowItem = $derived(items.find((i) => i.kind === "row" && i.id === rowId));

  async function pickClient(e: MouseEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    items = await linkIndex();
    picking = rect;
  }
  $effect(() => { if (rowId) linkIndex().then((l) => (items = l)).catch(() => {}); });
  /** The client's address from its form (Adresse, Ville… columns), when none is typed. */
  async function fillAddress(i: LinkItem) {
    if (clientAddress.trim() || !i.tableId) return;
    const [cols, rows] = await Promise.all([listColumns(i.tableId), listRows(i.tableId)]);
    const r = rows.find((x) => x.id === i.id);
    if (r) clientAddress = rowAddress(r, cols);
  }
  async function pdf() {
    if (!doc) return;
    await done(() => savePdf({ ...doc!, title, client, clientAddress, note, lines: lines.length ? parsedLines : [], amountCents: cents ?? doc!.amountCents,
      issuedOn: issuedDay, dueOn: dueDay || doc!.dueOn }));
  }

  async function save() {
    if (!valid || cents === null) return;
    const input = {
      kind, title, client, rowId, projectId: projectId || null, amountCents: cents, issuedOn: issuedDay,
      dueOn: dueDay || defaultDue(issuedDay), note, quoteId: start?.quoteId ?? null,
      lines: lines.length ? parsedLines.filter((l) => l.label || l.unitCents) : [], clientAddress,
    };
    if (!(await done(() => (doc ? updateDoc(doc.id, input) : addDoc(input))))) return;
    app.financeVersion++;
    say(doc ? "Enregistré." : kind === "quote" ? "Devis créé." : "Facture créée.", "ok");
    onsaved();
  }
  async function remove() {
    const d = doc;
    if (!d || !(await done(() => deleteDoc(d)))) return;
    app.financeVersion++;
    say(`${d.number} supprimé.`, "ok", { label: "Annuler", run: async () => { await restoreDoc(d); app.financeVersion++; } });
    onsaved();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && !picking) { e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong scrolls" role="dialog" aria-modal="true" aria-labelledby="doc-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <h2 id="doc-title">{doc ? `${doc.kind === "quote" ? "Devis" : "Facture"} ${doc.number}` : kind === "quote" ? "Nouveau devis" : "Nouvelle facture"}</h2>
    <form onsubmit={(e) => { e.preventDefault(); save(); }}>
      {#if !doc}
        <div class="ui-seg" role="radiogroup" aria-label="Type">
          <button type="button" role="radio" aria-checked={kind === "quote"} onclick={() => (kind = "quote")}>Devis</button>
          <button type="button" role="radio" aria-checked={kind === "invoice"} onclick={() => (kind = "invoice")}>Facture</button>
        </div>
      {/if}
      <div class="field"><span class="label">Client</span>
        <div class="client">
          <input bind:value={client} placeholder="Boulangerie Dupont" use:focusOnMount />
          {#if rowId}
            <span class="chip" title="Fiche liée"><Icon name="sheet" size={12} /> {rowItem?.hint ?? "fiche"} <button type="button" onclick={() => (rowId = null)} aria-label="Délier la fiche"><Icon name="x" size={11} /></button></span>
          {:else}
            <button type="button" class="ui-btn sm" onclick={pickClient}><Icon name="sheet" size={13} /> Fiche client…</button>
          {/if}
        </div>
      </div>
      <div class="field"><span class="label">Adresse du client <small>(sur le PDF)</small></span>
        <textarea bind:value={clientAddress} rows="2" placeholder="Rue, code postal, ville"></textarea>
      </div>
      <div class="field"><span class="label">Objet</span><input bind:value={title} placeholder="Site vitrine + 1 an d'hébergement" maxlength="120" /></div>
      {#if lines.length}
        <div class="lines">
          <div class="lh"><span>Désignation</span><span>Qté</span><span>Prix unitaire</span><span>Total</span><span></span></div>
          {#each lines as l, i (i)}
            <div class="lr">
              <input bind:value={l.label} placeholder="Création du site" aria-label="Désignation" />
              <input bind:value={l.qty} inputmode="decimal" aria-label="Quantité" class="q" />
              <input bind:value={l.unit} inputmode="decimal" placeholder="0" aria-label="Prix unitaire" class="u" />
              <span class="t">{formatEuros(lineTotal(parsedLines[i]))}</span>
              <button type="button" class="ui-btn ghost icon sm" onclick={() => (lines = lines.filter((_, j) => j !== i))} aria-label="Retirer la ligne"><Icon name="x" size={12} /></button>
            </div>
          {/each}
          <div class="lf">
            <button type="button" class="ui-btn sm ghost" onclick={() => (lines = [...lines, { label: "", qty: "1", unit: "" }])}><Icon name="plus" size={12} /> Ligne</button>
            <span class="grow"></span><b>Total {formatEuros(cents ?? 0)}</b>
          </div>
        </div>
      {/if}
      <div class="row">
        {#if !lines.length}
          <div class="field narrow"><span class="label">Montant <button type="button" class="link" onclick={detail}>détailler</button></span>
            <div class="money"><input bind:value={amount} inputmode="decimal" placeholder="1200" /><em>€</em></div>
            {#if cents}<small class="hint">{formatEuros(cents)}</small>{/if}
          </div>
        {/if}
        <div class="field"><span class="label">Date</span><input bind:value={issued} placeholder="03/12/2026" class:bad={!isDay(issuedDay)} /></div>
        <div class="field"><span class="label">{kind === "quote" ? "Valable jusqu'au" : "À payer avant le"}</span>
          <input bind:value={due} placeholder={isDay(issuedDay) ? editText("date", defaultDue(issuedDay)) : "dans 30 jours"} class:bad={!!due.trim() && !isDay(dueDay)} />
        </div>
      </div>
      {#if app.projects.length}
        <div class="field"><span class="label">Projet <small>(facultatif)</small></span>
          <Select label="Projet" value={projectId} onchange={(v) => (projectId = v)} options={[{ value: "", label: "Aucun" }, ...app.projects.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
      {/if}
      <div class="field"><span class="label">Note <small>(facultatif)</small></span><textarea bind:value={note} rows="2" placeholder="Conditions, acompte…"></textarea></div>
      <p class="hint">Micro-entreprise : montants sans TVA si tu es en franchise (« TVA non applicable, art. 293 B du CGI »). Une facture payée devient un revenu dans Finance.</p>
      <div class="actions">
        {#if doc}
          {#if confirmDelete}<button type="button" class="ui-btn danger" onclick={remove}>Oui, supprimer</button>
          {:else}<button type="button" class="ui-btn ghost danger" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>{/if}
        {/if}
        <span class="grow"></span>
        {#if doc}<button type="button" class="ui-btn" onclick={pdf} disabled={!valid}><Icon name="download" size={14} /> PDF</button>{/if}
        <button type="button" class="ui-btn" onclick={onclose}>Annuler</button>
        <button type="submit" class="ui-btn primary" disabled={!valid}>{doc ? "Enregistrer" : "Créer"}</button>
      </div>
    </form>
  </div>
</div>

{#if picking}
  <LinkPicker {items} exclude={new Set()} only={["row"]} anchor={picking} onclose={() => (picking = null)}
    onpick={(i) => { picking = null; rowId = i.id; if (!client.trim()) client = i.title; fillAddress(i); }} />
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(660px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 88vh; overflow: auto; }
  h2 { margin: 0 0 10px; font-size: var(--fs-lg); }
  form { display: flex; flex-direction: column; gap: 10px; }
  .label { display: block; color: var(--text-muted); font-size: var(--fs-xs); margin-bottom: 4px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 140px; }
  .field.narrow { flex: 0 0 150px; min-width: 0; }
  .field :global(.select), .field :global(.trigger) { width: 100%; }
  input, textarea { width: 100%; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; outline: none; resize: vertical; }
  input:focus, textarea:focus { border-color: var(--accent); }
  input.bad { border-color: var(--error); }
  .client { display: flex; gap: 6px; align-items: center; }
  .client input { flex: 1; }
  .chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 4px 4px 9px; border-radius: var(--r-pill); border: 1px solid var(--accent); font-size: var(--fs-xs); white-space: nowrap; }
  .chip button { display: grid; place-items: center; padding: 2px; border: none; background: none; color: var(--text-muted); cursor: pointer; }
  .money { position: relative; display: flex; }
  .money input { font-weight: 600; padding-right: 26px; font-variant-numeric: tabular-nums; }
  .money em { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-style: normal; color: var(--text-muted); }
  .hint { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .lines { display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 10px; background: var(--surface); }
  .lh, .lr { display: grid; grid-template-columns: minmax(0, 1fr) 58px 96px 92px 30px; gap: 6px; align-items: center; }
  .lh { font-size: var(--fs-2xs); color: var(--text-muted); padding: 0 2px; }
  .lr input { padding: 6px 8px; }
  .lr .q, .lr .u { text-align: right; }
  .lr .t { text-align: right; font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
  .lf { display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); }
  .link { padding: 0; margin-left: 6px; border: none; background: none; color: var(--accent); font: inherit; font-size: var(--fs-2xs); cursor: pointer; text-decoration: underline; }
  .grow { flex: 1; }
  .danger { color: var(--error); }
</style>
