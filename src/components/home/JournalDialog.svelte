<script lang="ts">
  import Icon from "../Icon.svelte";
  import { app, guard } from "../../lib/app.svelte";
  import { listJournal } from "../../lib/db/journal";
  import { listEntriesBetween } from "../../lib/db/entries";
  import { listSessions } from "../../lib/db/sessions";
  import { portal } from "../../lib/ui/portal";
  import { addDays, formatDay, today as dayOf } from "../../lib/dates";
  import { clock } from "../../lib/now.svelte";
  import { energyTrend, ENERGY_LABELS, insights, journalStreak, type Insight, type JournalDay } from "../../lib/journal/journal";

  // The journal of the last 60 days, the energy trend, and what goes with
  // good days (habits done, work sessions), once there is enough to say.
  let { onclose }: { onclose: () => void } = $props();
  let days = $state<JournalDay[]>([]);
  let found = $state<Insight[]>([]);
  let loaded = $state(false);

  $effect(() => {
    void app.journalVersion;
    const from = addDays(clock.today, -60);
    const [y, m, d] = from.split("-").map(Number);
    const fromIso = new Date(y, m - 1, d).toISOString();
    guard(() => Promise.all([listJournal(from), listEntriesBetween(fromIso, new Date().toISOString()), listSessions(fromIso)])).then((r) => {
      if (!r) return;
      days = r[0];
      const factors: { what: string; days: Set<string> }[] = [];
      for (const c of app.categories.filter((x) => !x.isSystem)) {
        const set = new Set(r[1].filter((e) => e.categoryId === c.id).map((e) => dayOf(new Date(e.occurredAt))));
        if (set.size) factors.push({ what: c.name, days: set });
      }
      factors.push({ what: "une séance de travail", days: new Set(r[2].map((s) => dayOf(new Date(s.startedAt)))) });
      found = insights(days, factors);
      loaded = true;
    });
  });
  const trend = $derived(energyTrend(days, clock.today));
  const streak = $derived(journalStreak(days, clock.today, addDays));
  const fmt = (n: number) => n.toLocaleString("fr-FR");
  function onkeydown(e: KeyboardEvent) { if (e.key === "Escape") { e.stopPropagation(); onclose(); } }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong scrolls" role="dialog" aria-modal="true" aria-labelledby="jr-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <header>
      <h2 id="jr-title">Mon journal</h2>
      <button type="button" class="ui-btn ghost icon sm" onclick={onclose} aria-label="Fermer"><Icon name="x" size={16} /></button>
    </header>
    <div class="stats">
      <div><b>{streak}</b><span>jour{streak > 1 ? "s" : ""} d'affilée</span></div>
      <div><b>{trend.now !== null ? fmt(trend.now) : "—"}</b><span>énergie moyenne, 7 derniers jours{#if trend.now !== null && trend.before !== null}{" "}({trend.now >= trend.before ? "+" : ""}{fmt(Math.round((trend.now - trend.before) * 10) / 10)}){/if}</span></div>
    </div>
    <h3>Ce qui va avec tes bons jours</h3>
    {#if !loaded}
      <p class="muted">…</p>
    {:else if !found.length}
      <p class="muted">Pas encore assez de jours notés : il faut au moins 4 jours avec et 4 sans une habitude (énergie notée) pour voir une tendance. Continue quelques semaines.</p>
    {:else}
      <ul class="ins">
        {#each found as f (f.what)}
          <li class:up={f.with > f.without}>
            <Icon name={f.with > f.without ? "trending-up" : "trending-down"} size={15} />
            <span>Les jours avec <b>{f.what}</b> : énergie <b>{fmt(f.with)}</b> sur 5, contre {fmt(f.without)} sans <small>({f.n[0]} et {f.n[1]} jours)</small></span>
          </li>
        {/each}
      </ul>
      <p class="hint">Ce sont des tendances, pas des preuves : d'autres choses jouent aussi.</p>
    {/if}
    <h3>Jours</h3>
    {#if loaded && !days.length}<p class="muted">Rien encore. Écris ton intention le matin et ta victoire le soir (bloc « Journal » de l'Accueil, /intention, /victoire, /energie 4).</p>{/if}
    <ul class="days">
      {#each days as d (d.day)}
        <li>
          <span class="dd">{formatDay(d.day)}</span>
          <span class="en" title={d.energy ? ENERGY_LABELS[d.energy] : "Énergie non notée"}>{#each [1, 2, 3, 4, 5] as n (n)}<i class:on={d.energy !== null && n <= d.energy}></i>{/each}</span>
          <span class="tx">{#if d.intention}<span>{d.intention}</span>{/if}{#if d.win}<span class="win"><Icon name="trophy" size={11} /> {d.win}</span>{/if}</span>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(640px, calc(100% - 32px)); border-radius: var(--radius); padding: 18px 20px; max-height: 86vh; overflow: auto; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; font-size: var(--fs-lg); }
  h3 { margin: 16px 0 6px; font-size: var(--fs-md); }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
  .stats div { display: flex; flex-direction: column; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface); }
  .stats b { font-size: var(--fs-xl); }
  .stats span { font-size: var(--fs-xs); color: var(--text-muted); }
  .muted { margin: 0; color: var(--text-muted); font-size: var(--fs-sm); line-height: 1.5; }
  .hint { margin: 6px 0 0; font-size: var(--fs-xs); color: var(--text-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .ins li { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); color: var(--text-2); }
  .ins li :global(svg) { flex-shrink: 0; margin-top: 2px; color: var(--warn); }
  .ins li.up :global(svg) { color: var(--ok); }
  .ins small { color: var(--text-muted); }
  .days li { display: grid; grid-template-columns: 90px 70px minmax(0, 1fr); gap: 10px; align-items: baseline; font-size: var(--fs-sm); padding: 6px 0; border-bottom: 1px solid var(--border); }
  .dd { color: var(--text-muted); font-size: var(--fs-xs); }
  .en { display: inline-flex; gap: 2px; }
  .en i { width: 10px; height: 10px; border-radius: 3px; background: color-mix(in srgb, var(--text) 12%, transparent); }
  .en i.on { background: var(--accent); }
  .tx { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .win { color: var(--text-2); font-size: var(--fs-xs); display: inline-flex; align-items: center; gap: 4px; }
</style>
