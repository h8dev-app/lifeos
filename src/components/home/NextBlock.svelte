<script lang="ts">
  import { onMount } from "svelte";
  import { app, guard } from "../../lib/app.svelte";
  import { listEvents } from "../../lib/db/events";
  import { addDays, formatDay } from "../../lib/dates";
  import { clock, useClock } from "../../lib/now.svelte";
  import { countdown, dayBar, nextItem, span } from "../../lib/dashboard/today";
  import { formatMinutes, minutesOf, type AgendaEvent } from "../../lib/agenda/agenda";

  // "Prochain": the item under way or coming next, its countdown, and the
  // day on a bar (8 h → 24 h) with the appointments and where now is.
  let events = $state<AgendaEvent[]>([]);
  onMount(() => useClock());
  $effect(() => {
    void app.agendaVersion;
    const t = clock.today;
    guard(() => listEvents(t, addDays(t, 7))).then((l) => (events = l ?? []));
  });
  const next = $derived(nextItem(events, clock.now, clock.today));
  const bar = $derived(dayBar(events.filter((e) => e.day === clock.today), clock.now));
  const when = $derived.by(() => {
    if (!next) return "";
    if (next.live) {
      const left = span(next.event).end - (clock.now.getHours() * 60 + clock.now.getMinutes());
      return `encore ${left >= 60 ? `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, "0")}` : `${left} min`}`;
    }
    if (next.event.day !== clock.today) return formatDay(next.event.day);
    return next.event.startAt && !next.event.allDay ? countdown(next.minutes) : "aujourd'hui";
  });
  const time = (e: AgendaEvent) => (e.startAt && !e.allDay ? formatMinutes(minutesOf(e.startAt)) : "Journée");
</script>

<div class="next">
  <div class="eyebrow"><span>{next?.live ? "En cours" : "Prochain"}</span><span class="cd">{when}</span></div>
  {#if next}
    <button class="big" onclick={() => { app.openAgendaDay = next.event.day; app.view = "agenda"; }}>{next.event.title}</button>
    <div class="meta">
      <b>{time(next.event)}</b> · {next.event.kind === "memo" ? "pense-bête" : "rendez-vous"}{#if next.event.location} · {next.event.location}{/if}
    </div>
  {:else}
    <div class="big none">Rien de prévu</div>
    <div class="meta">Ajoute un rendez-vous : <code>/rdv Dentiste @demain 14h</code></div>
  {/if}
  <div class="daybar" aria-hidden="true">
    <span class="fill" style:width="{bar.now * 100}%"></span>
    {#each bar.spans as s, i (i)}<span class="ev" style:left="{s.left * 100}%" style:width="{s.width * 100}%"></span>{/each}
    <span class="mark" style:left="{bar.now * 100}%"></span>
  </div>
  <div class="scale" aria-hidden="true"><span>8h</span><span>12h</span><span>16h</span><span>20h</span><span>24h</span></div>
</div>

<style>
  .next { display: flex; flex-direction: column; padding: var(--sp-3) var(--sp-1) 0; min-width: 0; }
  .eyebrow { display: flex; justify-content: space-between; gap: 8px; font: 600 var(--fs-2xs) var(--font); letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }
  .cd { color: var(--text-muted); text-transform: none; letter-spacing: 0; font-size: var(--fs-xs); }
  .big {
    margin: 8px 0 2px; padding: 0; border: none; background: none; color: var(--text); text-align: left; cursor: pointer;
    font: 600 clamp(16px, 9cqh, var(--fs-xl)) / 1.25 var(--font); letter-spacing: -0.01em;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .big:hover { color: var(--accent); }
  .big.none { color: var(--text-2); cursor: default; }
  .meta { color: var(--text-2); font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta b { color: var(--text); font-variant-numeric: tabular-nums; }
  .meta code { font-family: var(--mono); font-size: var(--fs-xs); }
  .daybar { position: relative; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 10%, transparent); margin: 12px 0 5px; }
  .fill { position: absolute; inset: 0 auto 0 0; border-radius: 3px; background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 35%, transparent), var(--accent)); }
  .ev { position: absolute; top: 0; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 45%, transparent); }
  .mark { position: absolute; top: -3px; width: 2px; height: 12px; margin-left: -1px; border-radius: 1px; background: var(--text); }
  .scale { display: flex; justify-content: space-between; font: var(--fs-2xs) var(--mono); color: var(--text-muted); }
  /* Short block (small screen): the hours under the bar go. */
  @container (max-height: 160px) { .scale { display: none; } .daybar { margin-bottom: 0; } }
</style>
