<script lang="ts">
  import Icon from "./Icon.svelte";
  import { app } from "../lib/app.svelte";
  import type { Task } from "../lib/db/tasks";
  import { addDays, formatDay } from "../lib/dates";
  import { clock } from "../lib/now.svelte";
  import { dueTone, priorityOf } from "../lib/tasks/board";
  import { taskBadges } from "../lib/links/badges.svelte";
  import { KINDS } from "../lib/links/links";

  // One kanban card: the round box ticks the task, a click opens it,
  // Ctrl/Shift+click (or the small box on hover) selects it. The coloured
  // edge is the priority; the dot in the details changes it.
  let {
    task, selected, selecting, onselect, onopen, oncycle, ondragstart, ondone,
  }: {
    task: Task;
    selected: boolean;
    selecting: boolean;
    onselect: () => void;
    onopen: () => void;
    oncycle: () => void;
    ondragstart: (e: DragEvent) => void;
    ondone: (done: boolean) => void;
  } = $props();

  const category = $derived(app.taskCategories.find((c) => c.id === task.categoryId));
  const project = $derived(app.projects.find((p) => p.id === task.projectId));
  const done = $derived(task.status === "done");
  const tone = $derived(done ? "" : dueTone(task.dueDate, clock.today));
  const later = $derived(!done && task.plannedFor !== null && task.plannedFor > clock.today);
  const prio = $derived(priorityOf(task.priority));
  // Client, goal… it is linked to (at most two shown).
  const links = $derived([
    ...(task.goalId && taskBadges.goals[task.goalId] ? [{ kind: "goal" as const, title: taskBadges.goals[task.goalId] }] : []),
    ...(taskBadges.byTask[task.id] ?? []),
  ].slice(0, 2));

  function click(e: MouseEvent) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || selecting) onselect();
    else onopen();
  }
</script>

<div class="card" class:selected class:done role="button" tabindex="0" draggable="true" style:--pc={prio.color}
  onclick={click} {ondragstart} aria-label={task.title}
  onkeydown={(e) => { if (e.key === "Enter") onopen(); if (e.key === " ") { e.preventDefault(); onselect(); } }}>
  <button class="ui-check" role="checkbox" aria-checked={done} aria-label={done ? `Rouvrir « ${task.title} »` : `Terminer « ${task.title} »`}
    onclick={(e) => { e.stopPropagation(); ondone(!done); }}>
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M20 6 9 17l-5-5" /></svg>
  </button>
  <span class="title">{task.title}</span>
  <input type="checkbox" class="select" class:visible={selecting} checked={selected}
    onclick={(e) => { e.stopPropagation(); onselect(); }} aria-label="Sélectionner « {task.title} »" />
  <div class="meta">
    <button class="prio" title="Priorité {prio.label.toLowerCase()} (clic pour changer)" aria-label="Priorité {prio.label}"
      onclick={(e) => { e.stopPropagation(); oncycle(); }}><span style:background={prio.color}></span></button>
    {#if category}<span class="cat"><i style:background={category.color}></i>{category.name}</span>{/if}
    {#if project}<span class="proj" style:color={project.color}>+{project.slug}</span>{/if}
    {#each links as l (l.kind + l.title)}<span class="lk" title="{KINDS[l.kind].label} : {l.title}"><Icon name={KINDS[l.kind].icon} size={11} /><span>{l.title}</span></span>{/each}
    {#if task.dueDate}
      <span class="ui-badge {tone}" title="Échéance"><Icon name="alarm-clock" size={11} />{formatDay(task.dueDate)}</span>
    {/if}
    {#if later}
      <span class="ui-badge" title="Reportée"><Icon name="calendar-clock" size={11} />{task.plannedFor === addDays(clock.today, 1) ? "demain" : formatDay(task.plannedFor!)}</span>
    {/if}
  </div>
</div>

<style>
  .card {
    position: relative; display: grid; grid-template-columns: auto 1fr auto; gap: 4px 10px; align-items: start;
    padding: 10px 10px 10px 14px; border-radius: var(--r-md); cursor: pointer; user-select: none;
    background: var(--surface-strong); border: 1px solid var(--border);
    transition: transform var(--dur-2) var(--ease), box-shadow var(--dur-2), border-color var(--dur-2);
  }
  /* Priority edge. */
  .card::before {
    content: ""; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0; background: var(--pc);
  }
  .card:hover { border-color: color-mix(in srgb, var(--text) 22%, transparent); transform: translateY(-1px); box-shadow: var(--e-2); }
  .card.selected { background: var(--accent-soft); border-color: var(--accent); }
  .ui-check { margin-top: 1px; }
  .title { font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
  .done .title { text-decoration: line-through; color: var(--text-muted); }
  .select { margin: 2px 0 0; width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; opacity: 0; transition: opacity var(--dur-1); }
  .card:hover .select, .select.visible, .card.selected .select { opacity: 1; }
  .meta { grid-column: 2 / 4; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--fs-xs); color: var(--text-muted); }
  .meta:empty { display: none; }
  .prio { display: grid; place-items: center; width: 16px; height: 16px; padding: 0; border: none; border-radius: 50%; background: none; cursor: pointer; }
  .prio span { width: 7px; height: 7px; border-radius: 50%; }
  .prio:hover { background: var(--surface); }
  .cat { display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); }
  .cat i { width: 7px; height: 7px; border-radius: 50%; }
  .proj { font-weight: 600; }
  .lk { display: inline-flex; align-items: center; gap: 4px; max-width: 170px; min-width: 0; color: var(--text-2); }
  .lk span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
