<script lang="ts">
  import Icon from "../Icon.svelte";
  import { app, done, guard } from "../../lib/app.svelte";
  import { listSessions } from "../../lib/db/sessions";
  import { clock } from "../../lib/now.svelte";
  import { focus, extendFocus, startFocus, stopFocus } from "../../lib/work/focus.svelte";
  import { clockText, elapsedMs, hoursText, remainingMs, type WorkSession } from "../../lib/work/sessions";

  // Work session: start 25 / 50 min (or choose what for), the time left
  // with a ring, Stop / +10; today's total.
  let today = $state<WorkSession[]>([]);
  $effect(() => {
    void app.sessionsVersion;
    const [y, m, d] = clock.today.split("-").map(Number);
    guard(() => listSessions(new Date(y, m - 1, d).toISOString())).then((l) => { if (l) today = l; });
  });
  const totalMin = $derived(today.reduce((t, s) => t + elapsedMs(s, focus.now) / 60_000, 0));
  const s = $derived(focus.running);
  const left = $derived(s ? remainingMs(s, focus.now) : null);
  const frac = $derived(s && s.plannedMinutes ? 1 - (left ?? 0) / (s.plannedMinutes * 60_000) : 0);
  const R = 34;
  const C = 2 * Math.PI * R;
</script>

{#if s}
  <div class="run">
    <svg viewBox="0 0 80 80" class="ring" aria-hidden="true">
      <circle cx="40" cy="40" r={R} class="track" />
      <circle cx="40" cy="40" r={R} class="prog" stroke-dasharray={C} stroke-dashoffset={C * (1 - frac)} />
    </svg>
    <div class="info">
      <b class="time">{left === null ? clockText(elapsedMs(s, focus.now)) : clockText(left)}</b>
      <span class="what">{focus.title}</span>
      {#if focus.quiet}<small><Icon name="bell" size={11} /> notifications en pause</small>{/if}
      <div class="acts">
        <button type="button" class="ui-btn sm" onclick={() => done(() => extendFocus(10))}>+10 min</button>
        <button type="button" class="ui-btn sm primary" onclick={() => done(stopFocus)}><Icon name="square" size={12} /> Arrêter</button>
      </div>
    </div>
  </div>
{:else}
  <div class="start">
    <div class="quick">
      <button type="button" class="ui-btn primary" onclick={() => done(() => startFocus({ item: null, label: "", minutes: 25, quiet: true, music: false }))}><Icon name="play" size={14} /> 25 min</button>
      <button type="button" class="ui-btn" onclick={() => done(() => startFocus({ item: null, label: "", minutes: 50, quiet: true, music: false }))}>50 min</button>
      <button type="button" class="ui-btn ghost" onclick={() => (focus.dialog = true)}>Sur quoi ?…</button>
    </div>
    <p class="sum">{totalMin >= 1 ? `Aujourd'hui : ${hoursText(totalMin)} en ${today.length} séance${today.length > 1 ? "s" : ""}` : "Aucune séance aujourd'hui."}</p>
  </div>
{/if}

<style>
  .run { display: flex; align-items: center; gap: 16px; height: 100%; }
  .ring { width: 84px; height: 84px; flex-shrink: 0; transform: rotate(-90deg); }
  .track { fill: none; stroke: color-mix(in srgb, var(--text) 10%, transparent); stroke-width: 6; }
  .prog { fill: none; stroke: var(--accent); stroke-width: 6; stroke-linecap: round; transition: stroke-dashoffset 1s linear; }
  .info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .time { font: 600 var(--fs-2xl) / 1.1 var(--font); font-variant-numeric: tabular-nums; }
  .what { color: var(--text-2); font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { display: inline-flex; align-items: center; gap: 4px; color: var(--text-muted); font-size: var(--fs-2xs); }
  .acts { display: flex; gap: 6px; margin-top: 6px; }
  .start { display: flex; flex-direction: column; gap: 10px; }
  .quick { display: flex; gap: 6px; flex-wrap: wrap; }
  .sum { margin: 0; font-size: var(--fs-sm); color: var(--text-2); }
</style>
