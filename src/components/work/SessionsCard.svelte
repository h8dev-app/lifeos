<script lang="ts">
  import Icon from "../Icon.svelte";
  import { app, guard } from "../../lib/app.svelte";
  import { deleteSession, listSessions } from "../../lib/db/sessions";
  import { listDocs } from "../../lib/db/pro";
  import { linkIndex } from "../../lib/links/index";
  import { KINDS, refKey, type LinkItem } from "../../lib/links/links";
  import { openItem } from "../../lib/links/open";
  import { addDays } from "../../lib/dates";
  import { weekStart } from "../../lib/habits/habits";
  import { formatEuros } from "../../lib/finance/finance";
  import { clock } from "../../lib/now.svelte";
  import { focus } from "../../lib/work/focus.svelte";
  import { elapsedMs, hourlyRate, hoursText, minutesOn, totalsByTarget, type WorkSession } from "../../lib/work/sessions";
  import type { ProDoc } from "../../lib/pro/pro";

  // Activité › Séances: time per project / client this week (or month),
  // and the real hourly rate where money came in (paid invoices).
  let range = $state<"week" | "month">("week");
  let sessions = $state<WorkSession[]>([]);
  let docs = $state<ProDoc[]>([]);
  let items = $state<Map<string, LinkItem>>(new Map());
  $effect(() => {
    void app.sessionsVersion;
    void app.financeVersion;
    guard(() => Promise.all([listSessions(), listDocs(), linkIndex()])).then((r) => {
      if (!r) return;
      [sessions, docs] = [r[0], r[1]];
      items = new Map(r[2].map((i) => [refKey(i), i]));
    });
  });
  const from = $derived(range === "week" ? weekStart(clock.today) : `${clock.today.slice(0, 7)}-01`);
  const iso = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toISOString(); };
  const totals = $derived(totalsByTarget(sessions, iso(from), iso(addDays(clock.today, 1)), focus.now));
  const sum = $derived(totals.reduce((t, x) => t + x.minutes, 0));
  const max = $derived(Math.max(1, ...totals.map((t) => t.minutes)));

  /** Paid invoices of a client form or a project, all time. */
  const paidFor = (kind: string, id: string) =>
    docs.filter((d) => d.kind === "invoice" && d.status === "paid" && ((kind === "row" && d.rowId === id) || (kind === "project" && d.projectId === id)))
      .reduce((s, d) => s + d.amountCents, 0);
  function rateOf(s: WorkSession): string | null {
    if (!s.targetKind || !s.targetId) return null;
    const r = hourlyRate(paidFor(s.targetKind, s.targetId), minutesOn(sessions, s.targetKind, s.targetId, focus.now));
    return r === null ? null : `${formatEuros(r, true)}/h`;
  }
  const titleOf = (s: WorkSession) => (s.targetKind && s.targetId ? items.get(`${s.targetKind}:${s.targetId}`)?.title : null) ?? (s.label || "Sans sujet");
  const todayList = $derived(sessions.filter((s) => s.startedAt >= iso(clock.today)));
  const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
</script>

<h3>Séances de travail <span class="accent">{hoursText(sum)}</span>
  <span class="ui-seg sm seg" role="radiogroup" aria-label="Période">
    <button type="button" role="radio" aria-checked={range === "week"} onclick={() => (range = "week")}>Semaine</button>
    <button type="button" role="radio" aria-checked={range === "month"} onclick={() => (range = "month")}>Mois</button>
  </span>
</h3>
{#if !totals.length}
  <p class="muted">Aucune séance {range === "week" ? "cette semaine" : "ce mois-ci"}. Lance-en une avec /focus ou le bloc « Séance de travail ».</p>
{:else}
  <ul class="tot">
    {#each totals as t (t.key)}
      {@const item = t.session.targetKind && t.session.targetId ? items.get(`${t.session.targetKind}:${t.session.targetId}`) : null}
      {@const rate = rateOf(t.session)}
      <li>
        <button type="button" class="name" disabled={!item} onclick={() => item && openItem(item)}>
          {#if t.session.targetKind}<Icon name={KINDS[t.session.targetKind].icon} size={13} />{/if}<span>{titleOf(t.session)}</span>
        </button>
        <span class="bar"><span style:width="{(t.minutes / max) * 100}%"></span></span>
        <b>{hoursText(t.minutes)}</b>
        {#if rate}<span class="rate" title="Factures payées ÷ temps passé (depuis le début)">{rate}</span>{/if}
      </li>
    {/each}
  </ul>
{/if}
<button type="button" class="ui-btn sm start" onclick={() => (focus.dialog = true)} disabled={!!focus.running}><Icon name="play" size={13} /> Démarrer une séance</button>
{#if todayList.length}
  <p class="h4">Aujourd'hui</p>
  <ul class="day">
    {#each todayList as s (s.id)}
      <li><span class="tm">{time(s.startedAt)}</span><span class="t">{titleOf(s)}</span><span class="d">{s.endedAt ? hoursText(elapsedMs(s, focus.now) / 60_000) : "en cours"}</span>
        {#if s.endedAt}<button type="button" class="x" onclick={() => guard(async () => { await deleteSession(s.id); app.sessionsVersion++; })} aria-label="Supprimer cette séance"><Icon name="x" size={11} /></button>{/if}</li>
    {/each}
  </ul>
{/if}

<style>
  h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 12px; font-size: 14px; font-weight: 600; }
  .accent { color: var(--accent); }
  .seg { margin-left: auto; }
  .muted { color: var(--text-muted); font-size: var(--fs-sm); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .tot li { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(40px, 1fr) auto auto; align-items: center; gap: 8px; font-size: var(--fs-sm); }
  .name { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0; border: none; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
  .name:disabled { cursor: default; }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name :global(svg) { flex-shrink: 0; color: var(--text-muted); }
  .bar { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 8%, transparent); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--accent); border-radius: 3px; }
  b { font-variant-numeric: tabular-nums; font-size: var(--fs-xs); }
  .rate { font-size: var(--fs-2xs); font-weight: 600; color: var(--ok); white-space: nowrap; }
  .start { margin-top: 12px; }
  .h4 { margin: 14px 0 6px; font-size: var(--fs-2xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
  .day li { display: flex; align-items: center; gap: 8px; font-size: var(--fs-xs); color: var(--text-2); }
  .tm { font-variant-numeric: tabular-nums; color: var(--text-muted); }
  .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x { opacity: 0; padding: 2px; border: none; background: none; color: var(--text-muted); cursor: pointer; }
  .day li:hover .x { opacity: 1; }
</style>
