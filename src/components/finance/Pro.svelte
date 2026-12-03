<script lang="ts">
  import { savePdf } from "../../lib/pro/save";
  import Icon from "../Icon.svelte";
  import DocDialog from "./DocDialog.svelte";
  import { app, done, guard, reloadSettings, say } from "../../lib/app.svelte";
  import { listDocs, setDocStatus } from "../../lib/db/pro";
  import { saveSetting } from "../../lib/settings";
  import { formatEuros } from "../../lib/finance/finance";
  import { daysBetween, formatDay } from "../../lib/dates";
  import { clock } from "../../lib/now.svelte";
  import { cashedBetween, contribution, daysLate, deadlines, isLate, STATUS, summarize, type DeclareMode, type DocKind, type DocStatus, type ProDoc } from "../../lib/pro/pro";

  // Finance › Pro: quotes and invoices, turnover of the year against the
  // micro-entreprise ceiling, money to cash, declaration deadlines.
  let docs = $state<ProDoc[]>([]);
  let loaded = $state(false);
  let filter = $state<"all" | "quote" | "invoice" | "tocash">("all");
  let dialog = $state<{ doc: ProDoc | null; kind: DocKind; start?: Partial<ProDoc> } | null>(null);
  let showSettings = $state(false);
  let showInfo = $state(false);

  $effect(() => {
    void app.financeVersion;
    // A document asked from a client form: a new one, or one to open.
    const ask = app.openDoc;
    app.openDoc = null;
    guard(listDocs).then((d) => {
      if (d) docs = d;
      loaded = true;
      if (ask?.docId) {
        const doc = docs.find((x) => x.id === ask.docId);
        if (doc) dialog = { doc, kind: doc.kind };
      } else if (ask) dialog = { doc: null, kind: ask.kind, start: ask.start };
    });
  });

  const s = $derived(summarize(docs, clock.today));
  const year = $derived(clock.today.slice(0, 4));
  const ceiling = $derived(app.settings.proCeiling * 100);
  const ceilPct = $derived(ceiling > 0 ? Math.min(100, Math.round((s.turnover / ceiling) * 100)) : 0);
  const rate = $derived(app.settings.proRate);
  const dl = $derived(deadlines(clock.today, app.settings.proDeclare as DeclareMode, app.settings.proCfe, 3));
  const shown = $derived(docs.filter((d) => filter === "all" ? true
    : filter === "tocash" ? d.kind === "invoice" && d.status === "sent" : d.kind === filter));

  type ProKey = "proRate" | "proCeiling" | "proDeclare" | "proCfe" | "proName" | "proTrade" | "proAddress" | "proSiret" | "proEmail" | "proPhone" | "proIban" | "proVatFree" | "proMentions";
  async function set<K extends ProKey>(key: K, value: (typeof app.settings)[K]) {
    if (await done(() => saveSetting(key, value))) await reloadSettings();
  }
  async function status(d: ProDoc, st: DocStatus) {
    if (!(await done(() => setDocStatus(d, st, st === "paid" ? clock.today : null)))) return;
    app.financeVersion++;
    if (st === "paid") say(`${d.number} payée : ${formatEuros(d.amountCents)} ajoutés aux revenus de Finance.`, "ok");
  }
  function invoiceFrom(q: ProDoc) {
    dialog = { doc: null, kind: "invoice", start: { kind: "invoice", client: q.client, rowId: q.rowId, projectId: q.projectId, title: q.title, amountCents: q.amountCents, quoteId: q.id, lines: q.lines, clientAddress: q.clientAddress } };
  }
  function openClient(d: ProDoc) {
    if (!d.rowId) return;
    guard(async () => {
      const { linkIndex } = await import("../../lib/links/index");
      const i = (await linkIndex()).find((x) => x.kind === "row" && x.id === d.rowId);
      if (i?.tableId) { app.openTable = { tableId: i.tableId, rowId: i.id }; app.view = "tables"; }
    });
  }
  const until = (due: string) => {
    const n = daysBetween(clock.today, due);
    return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} j`;
  };
</script>

<div class="pro">
  <div class="kpis">
    <div class="kpi glass">
      <span class="k">Chiffre d'affaires {year}</span>
      <b>{formatEuros(s.turnover, true)}</b>
      <span class="bar"><span style:width="{ceilPct}%" class:warn={ceilPct >= 80}></span></span>
      <small>{ceilPct} % du plafond ({formatEuros(ceiling, true)})</small>
    </div>
    <div class="kpi glass">
      <span class="k">À encaisser</span>
      <b>{formatEuros(s.toCash, true)}</b>
      <small class:late={s.lateCount > 0}>{s.lateCount ? `${s.lateCount} facture${s.lateCount > 1 ? "s" : ""} en retard` : "Rien en retard"}</small>
    </div>
    <div class="kpi glass">
      <span class="k">Devis en attente</span>
      <b>{formatEuros(s.pendingQuotes, true)}</b>
      <small>envoyés, sans réponse</small>
    </div>
    <div class="kpi glass">
      <span class="k">Prochaine échéance</span>
      {#if dl[0]}
        <b class="sm">{dl[0].label}</b>
        <small>{formatDay(dl[0].due)} · {until(dl[0].due)}{#if dl[0].from && rate} · ~{formatEuros(contribution(cashedBetween(docs, dl[0].from, dl[0].to!), rate))}{/if}</small>
      {:else}
        <b class="sm">—</b>
        <button type="button" class="link" onclick={() => (showSettings = true)}>Règle tes déclarations</button>
      {/if}
    </div>
  </div>

  <details class="settings glass" bind:open={showInfo}>
    <summary><Icon name="file-text" size={14} /> Mes informations sur les devis et factures (PDF){#if !app.settings.proName.trim() || !app.settings.proSiret.trim()}<span class="todo">à remplir</span>{/if}</summary>
    <div class="sgrid info">
      <label>Nom (avec « EI »)<input value={app.settings.proName} placeholder="Prénom Nom EI" onchange={(e) => set("proName", e.currentTarget.value)} /></label>
      <label>Nom commercial<input value={app.settings.proTrade} placeholder="Facultatif" onchange={(e) => set("proTrade", e.currentTarget.value)} /></label>
      <label>SIRET<input value={app.settings.proSiret} placeholder="123 456 789 00012" onchange={(e) => set("proSiret", e.currentTarget.value)} /></label>
      <label>E-mail<input value={app.settings.proEmail} onchange={(e) => set("proEmail", e.currentTarget.value)} /></label>
      <label>Téléphone<input value={app.settings.proPhone} onchange={(e) => set("proPhone", e.currentTarget.value)} /></label>
      <label>IBAN (pour le virement)<input value={app.settings.proIban} placeholder="Facultatif" onchange={(e) => set("proIban", e.currentTarget.value)} /></label>
      <label class="wide">Adresse<textarea rows="2" value={app.settings.proAddress} placeholder="Rue&#10;Code postal Ville" onchange={(e) => set("proAddress", e.currentTarget.value)}></textarea></label>
      <label class="chk wide"><input type="checkbox" checked={app.settings.proVatFree} onchange={(e) => set("proVatFree", e.currentTarget.checked)} /> Franchise en base de TVA (mention « TVA non applicable, art. 293 B du CGI »)</label>
      <label class="wide">Mentions en plus (assurance pro, conditions…)<textarea rows="2" value={app.settings.proMentions} onchange={(e) => set("proMentions", e.currentTarget.value)}></textarea></label>
    </div>
    <p class="hint">Sur chaque facture : date d'échéance, pas d'escompte, pénalités de retard (trois fois le taux d'intérêt légal) et indemnité de 40 € pour les clients professionnels. Sur chaque devis : durée de validité et « Bon pour accord ». Vérifie les mentions obligatoires pour ton activité (economie.gouv.fr, URSSAF) : LifeOS donne une base, pas un conseil juridique. Ces informations restent sur cet ordinateur.</p>
  </details>

  <details class="settings glass" bind:open={showSettings}>
    <summary><Icon name="settings" size={14} /> Micro-entreprise : taux, déclarations, plafond</summary>
    <div class="sgrid">
      <label>Taux de cotisations
        <span class="in"><input type="number" min="0" max="50" step="0.1" value={rate || ""} placeholder="ex. 21,2"
          onchange={(e) => set("proRate", Math.max(0, Number(e.currentTarget.value) || 0))} /> %</span>
      </label>
      <div>Déclarations URSSAF
        <div class="ui-seg sm" role="radiogroup" aria-label="Déclarations">
          {#each [["mensuel", "Mensuelles"], ["trimestriel", "Trimestrielles"], ["off", "Aucune"]] as [v, l] (v)}
            <button type="button" role="radio" aria-checked={app.settings.proDeclare === v} onclick={() => set("proDeclare", v)}>{l}</button>
          {/each}
        </div>
      </div>
      <label>Plafond de chiffre d'affaires
        <span class="in"><input type="number" min="0" step="100" value={app.settings.proCeiling} onchange={(e) => set("proCeiling", Math.max(0, Number(e.currentTarget.value) || 0))} /> €</span>
      </label>
      <label class="chk"><input type="checkbox" checked={app.settings.proCfe} onchange={(e) => set("proCfe", e.currentTarget.checked)} /> Rappeler la CFE (15 décembre)</label>
    </div>
    <p class="hint">Vérifie ton taux et ton plafond sur autoentrepreneur.urssaf.fr : ils dépendent de ton activité et changent selon les années. LifeOS ne fait qu'estimer à partir des factures payées ; un rappel arrive 3 jours avant chaque échéance.</p>
    {#if dl.length}
      <ul class="dl">
        {#each dl as d (d.label)}
          <li><Icon name={d.kind === "cfe" ? "briefcase" : "calendar-clock"} size={13} /> <span>{d.label}</span>
            <small>{formatDay(d.due)} · {until(d.due)}{#if d.from} · CA {formatEuros(cashedBetween(docs, d.from, d.to!), true)}{#if rate} · ~{formatEuros(contribution(cashedBetween(docs, d.from, d.to!), rate), true)} à payer{/if}{/if}</small></li>
        {/each}
      </ul>
    {/if}
  </details>

  <div class="bar2">
    <div class="ui-seg" role="tablist" aria-label="Documents">
      {#each [["all", "Tout"], ["quote", "Devis"], ["invoice", "Factures"], ["tocash", "À encaisser"]] as [v, l] (v)}
        <button type="button" role="tab" aria-selected={filter === v} onclick={() => (filter = v as typeof filter)}>{l}</button>
      {/each}
    </div>
    <span class="grow"></span>
    <button type="button" class="ui-btn" onclick={() => (dialog = { doc: null, kind: "quote" })}><Icon name="plus" size={14} /> Devis</button>
    <button type="button" class="ui-btn primary" onclick={() => (dialog = { doc: null, kind: "invoice" })}><Icon name="plus" size={14} /> Facture</button>
  </div>

  {#if !loaded}
    <p class="muted">…</p>
  {:else if !shown.length}
    <div class="ui-empty glass">
      <b>{docs.length ? "Rien ici" : "Aucun devis ni facture"}</b>
      Crée un devis pour un client : une fois accepté, il devient une facture en un clic ; payée, elle entre dans tes revenus (et tes objectifs).
    </div>
  {:else}
    <ul class="docs">
      {#each shown as d (d.id)}
        {@const late = isLate(d, clock.today)}
        <li class="glass" class:late>
          <button type="button" class="main" onclick={() => (dialog = { doc: d, kind: d.kind })}>
            <span class="num">{d.number}</span>
            <span class="who"><b>{d.client || "Sans client"}</b><small>{d.title}</small></span>
            <span class="amt">{formatEuros(d.amountCents)}</span>
            <span class="when">{#if late}<span class="lt">en retard de {daysLate(d.dueOn!, clock.today)} j</span>{:else if d.status === "paid"}payée · {formatDay(d.paidOn ?? d.issuedOn)}{:else}{formatDay(d.issuedOn)}{#if d.dueOn && d.status === "sent"} → {formatDay(d.dueOn)}{/if}{/if}</span>
            <span class="ui-badge {STATUS[d.status].tone}">{STATUS[d.status].label}</span>
          </button>
          <span class="acts">
            {#if d.rowId}<button type="button" class="ui-btn ghost icon sm" onclick={() => openClient(d)} title="Ouvrir la fiche client" aria-label="Fiche client"><Icon name="sheet" size={13} /></button>{/if}
            <button type="button" class="ui-btn ghost icon sm" onclick={() => done(() => savePdf(d))} title="Enregistrer en PDF" aria-label="PDF de {d.number}"><Icon name="download" size={13} /></button>
            {#if d.status === "draft"}
              <button type="button" class="ui-btn sm" onclick={() => status(d, "sent")}>Envoyé{d.kind === "invoice" ? "e" : ""}</button>
            {:else if d.kind === "quote" && d.status === "sent"}
              <button type="button" class="ui-btn sm" onclick={() => status(d, "accepted")}>Accepté</button>
              <button type="button" class="ui-btn sm ghost" onclick={() => status(d, "refused")}>Refusé</button>
            {:else if d.kind === "quote" && d.status === "accepted" && !docs.some((x) => x.quoteId === d.id)}
              <button type="button" class="ui-btn sm primary" onclick={() => invoiceFrom(d)}>Facturer</button>
            {:else if d.kind === "invoice" && d.status === "sent"}
              <button type="button" class="ui-btn sm primary" onclick={() => status(d, "paid")}>Payée</button>
            {:else if d.kind === "invoice" && d.status === "paid"}
              <button type="button" class="ui-btn sm ghost" onclick={() => status(d, "sent")} title="Annuler le paiement (retire le revenu)">Pas payée</button>
            {/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if dialog}
  <DocDialog doc={dialog.doc} kind={dialog.kind} start={dialog.start ?? null} onclose={() => (dialog = null)} onsaved={() => (dialog = null)} />
{/if}

<style>
  .pro { display: flex; flex-direction: column; gap: var(--sp-3); }
  .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-3); }
  .kpi { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-radius: var(--radius); min-width: 0; }
  .k { font-size: var(--fs-xs); color: var(--text-muted); }
  .kpi b { font: 600 var(--fs-xl) / 1.15 var(--font); font-variant-numeric: tabular-nums; }
  .kpi b.sm { font-size: var(--fs-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kpi small { font-size: var(--fs-xs); color: var(--text-2); }
  .kpi small.late, .lt { color: var(--error); font-weight: 600; }
  .bar { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 10%, transparent); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--ok); }
  .bar span.warn { background: var(--warn); }
  .link { align-self: flex-start; padding: 0; border: none; background: none; color: var(--accent); font: inherit; font-size: var(--fs-xs); cursor: pointer; text-decoration: underline; }
  .settings { padding: 10px 14px; border-radius: var(--radius); }
  .settings summary { display: flex; align-items: center; gap: 7px; font-size: var(--fs-sm); color: var(--text-2); cursor: pointer; list-style: none; }
  .settings summary::-webkit-details-marker { display: none; }
  .sgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 12px; font-size: var(--fs-xs); color: var(--text-muted); }
  .sgrid > * { display: flex; flex-direction: column; gap: 5px; }
  .sgrid .chk { flex-direction: row; align-items: center; gap: 7px; color: var(--text-2); font-size: var(--fs-sm); }
  .in { display: inline-flex; align-items: center; gap: 6px; color: var(--text-2); }
  .in input { width: 110px; padding: 6px 9px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; outline: none; }
  .in input:focus { border-color: var(--accent); }
  .info input, .info textarea { width: 100%; padding: 6px 9px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; resize: vertical; }
  .info input:focus, .info textarea:focus { border-color: var(--accent); }
  .info .wide { grid-column: 1 / -1; }
  .info .chk input { width: auto; }
  .todo { margin-left: 8px; padding: 1px 8px; border-radius: var(--r-pill); background: color-mix(in srgb, var(--warn) 18%, transparent); color: var(--warn); font-size: var(--fs-2xs); font-weight: 600; }
  .hint { margin: 10px 0 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .dl { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .dl li { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); }
  .dl small { margin-left: auto; color: var(--text-muted); font-size: var(--fs-xs); }
  .bar2 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .docs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .docs li { display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 4px; border-radius: var(--r-md); }
  .docs li.late { box-shadow: inset 3px 0 0 var(--error); }
  .main { flex: 1; min-width: 0; display: grid; grid-template-columns: 96px minmax(0, 1fr) 110px 170px auto; align-items: center; gap: 12px; padding: 8px 10px; border: none; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; border-radius: var(--r-sm); }
  .main:hover { background: var(--surface); }
  .num { font: 500 var(--fs-xs) var(--mono); color: var(--text-2); }
  .who { display: flex; flex-direction: column; min-width: 0; }
  .who b, .who small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who small { color: var(--text-muted); font-size: var(--fs-xs); }
  .amt { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
  .when { font-size: var(--fs-xs); color: var(--text-2); }
  .acts { display: flex; gap: 4px; flex-shrink: 0; }
  @media (max-width: 1100px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .main { grid-template-columns: 90px minmax(0, 1fr) 100px auto; } .when { display: none; } }
</style>
