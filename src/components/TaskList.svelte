<script lang="ts">
  import Icon from "./Icon.svelte";
  import { flip } from "svelte/animate";
  import { guard, reloadTasks, say } from "../lib/app.svelte";
  import { deleteTask, postponeTask, setTaskDone, type Task } from "../lib/db/tasks";
  import { formatDay } from "../lib/dates";
  import { clock, useClock } from "../lib/now.svelte";
  import { onMount } from "svelte";
  import { priorityOf } from "../lib/tasks/board";
  import { app } from "../lib/app.svelte";

  // `compact`: dashboard version (no postpone/delete buttons).
  let { tasks, compact = false }: { tasks: Task[]; compact?: boolean } = $props();

  const run = (action: () => Promise<void>) => guard(async () => { await action(); await reloadTasks(); });
  /** Tick (or untick); ticking offers "Annuler" for a few seconds. */
  async function done(t: Task) {
    const now = !t.doneAt;
    await run(() => setTaskDone(t.id, now));
    if (now) say(`« ${t.title} » faite.`, "ok", { label: "Annuler", run: () => run(() => setTaskDone(t.id, false)) });
  }
  onMount(() => useClock());
  const overdue = (t: Task) => !t.doneAt && t.dueDate !== null && t.dueDate < clock.today;
</script>

<ul>
  {#each tasks as t (t.id)}
    <li class:done={t.doneAt} animate:flip={{ duration: 240 }}>
      <button class="ui-check" role="checkbox" aria-checked={!!t.doneAt} aria-label="Terminer « {t.title} »"
        onclick={() => done(t)}>
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M20 6 9 17l-5-5" /></svg>
      </button>
      <span class="prio" title="Priorité {priorityOf(t.priority).label.toLowerCase()}" style:background={priorityOf(t.priority).color}></span>
      <span class="title">{t.title}</span>
      {#if t.categoryId}
        {@const cat = app.taskCategories.find((c) => c.id === t.categoryId)}
        {#if cat}<span class="cat" style:color={cat.color}>#{cat.name}</span>{/if}
      {/if}
      {#if t.dueDate}
        <span class="due" class:late={overdue(t)} title="Échéance"><Icon name="alarm-clock" size={12} /> {formatDay(t.dueDate)}</span>
      {/if}
      {#if !compact && !t.doneAt}
        <button onclick={() => run(() => postponeTask(t.id))} title="Reporter à demain"><Icon name="arrow-right" size={13} /> demain</button>
        <button class="del" onclick={() => run(() => deleteTask(t.id))} aria-label="Supprimer"><Icon name="x" size={15} /></button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li {
    display: flex; align-items: center; gap: 10px; min-height: 36px;
    padding: 6px 10px; background: var(--surface); border-radius: var(--r-sm);
  }
  .prio { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .cat { font-size: 12px; white-space: nowrap; }
  .title { flex: 1; }
  .done .title { text-decoration: line-through; color: var(--text-muted); }
  .due { font-size: 13px; color: var(--text-muted); }
  .late { color: var(--error); }
  button:not(.ui-check) {
    background: none; border: 1px solid transparent; border-radius: 6px;
    color: var(--text-muted); cursor: pointer; font-size: 13px; padding: 2px 6px;
    opacity: 0; transition: opacity 0.15s;
  }
  li:hover button, button:focus-visible { opacity: 1; }
  button:not(.ui-check):hover { border-color: var(--border); color: var(--text); }
  .del { font-size: 18px; }
  .del:hover { color: var(--error); }
</style>
