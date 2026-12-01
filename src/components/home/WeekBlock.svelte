<script lang="ts">
  import { onMount } from "svelte";
  import { app, guard } from "../../lib/app.svelte";
  import { listEvents } from "../../lib/db/events";
  import { addDays } from "../../lib/dates";
  import { clock, useClock } from "../../lib/now.svelte";
  import { formatMinutes, minutesOf, type AgendaEvent } from "../../lib/agenda/agenda";
  import { priorityOf } from "../../lib/tasks/board";

  // The 7 coming days side by side: appointments and tasks due each day.
  let events = $state<AgendaEvent[]>([]);
  onMount(() => useClock());
  $effect(() => {
    void app.agendaVersion;
    const t = clock.today;
    guard(() => listEvents(t, addDays(t, 6))).then((l) => (events = l ?? []));
  });
  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(clock.today, i)));
  const label = (d: string) => {
    const [y, m, n] = d.split("-").map(Number);
    return new Date(y, m - 1, n).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
  };
  const dayNum = (d: string) => Number(d.slice(8));
  const itemsOf = (d: string) => [
    ...events.filter((e) => e.day === d).map((e) => ({
      id: e.id, text: `${e.startAt && !e.allDay ? `${formatMinutes(minutesOf(e.startAt))} ` : ""}${e.title}`,
      color: e.kind === "memo" ? "var(--warn)" : "var(--accent)",
    })),
    ...app.tasks.filter((t) => t.status !== "done" && t.dueDate === d).map((t) => ({ id: t.id, text: t.title, color: priorityOf(t.priority).color })),
  ];
  function open(d: string) {
    app.openAgendaDay = d;
    app.view = "agenda";
  }
</script>

<div class="week">
  {#each days as d, i (d)}
    {@const items = itemsOf(d)}
    <button class="day" class:today={i === 0} onclick={() => open(d)} title="Voir dans l'agenda">
      <b>{label(d)} <span>{dayNum(d)}</span></b>
      {#each items.slice(0, 4) as it (it.id)}<span class="it"><i style:background={it.color}></i>{it.text}</span>{/each}
      {#if items.length > 4}<span class="more">+{items.length - 4}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; height: calc(100% - 4px); min-height: 70px; }
  .day {
    display: flex; flex-direction: column; align-items: stretch; gap: 3px; min-width: 0; padding: 6px 6px 8px;
    border-radius: var(--r-sm); border: 1px solid var(--border); background: none; color: var(--text-2);
    font: var(--fs-2xs) var(--font); text-align: left; cursor: pointer; overflow: hidden;
  }
  .day:hover { border-color: color-mix(in srgb, var(--text) 25%, transparent); }
  .day.today { border-color: color-mix(in srgb, var(--accent) 55%, transparent); background: var(--accent-soft); }
  b { display: flex; justify-content: space-between; font: 600 var(--fs-xs) var(--font); color: var(--text); text-transform: capitalize; }
  b span { color: var(--text-muted); font-weight: 500; }
  .it { display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .it i { width: 5px; height: 5px; border-radius: 50%; flex: none; }
  .more { color: var(--text-muted); }
</style>
