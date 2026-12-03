<script lang="ts">
  import { app, guard } from "../../lib/app.svelte";
  import { clock } from "../../lib/now.svelte";
  import { formatGoalValue, goalPace, STATUS_LABELS, type LifeGoal } from "../../lib/goals/goals";
  import { isMoneyGoal, unitOf, type GoalContext } from "../../lib/goals/describe";
  import { loadGoals } from "../../lib/goals/values";

  // The goals in short: name, value / target, bar with today's mark, status.
  let data = $state<{ goals: LifeGoal[]; values: Record<string, number>; ctx: GoalContext } | null>(null);
  $effect(() => {
    void app.goalsVersion;
    void app.tablesVersion;
    void app.financeVersion;
    void app.recent;
    void app.tasks;
    const base = { categories: app.categories, subs: app.habitSubs, projects: app.projects };
    guard(() => loadGoals(clock.today, base)).then((r) => { if (r) data = r; });
  });
  function open(id?: string) {
    if (id) app.openGoalId = id;
    app.projectsTab = "goals";
    app.view = "projects";
  }
</script>

{#if !data}
  <p class="muted">…</p>
{:else if !data.goals.some((x) => !x.parentId)}
  <p class="ui-empty"><b>Aucun objectif</b>10 clients signés, 2 000 € par mois, sport 3 fois par semaine… ils se remplissent tout seuls.
    <button type="button" class="ui-btn sm primary" onclick={() => open()}>Créer un objectif</button></p>
{:else}
  <ul>
    {#each data.goals.filter((x) => !x.parentId) as g (g.id)}
      {@const v = data.values[g.id] ?? 0}
      {@const p = goalPace(g, v, clock.today)}
      {@const money = isMoneyGoal(g.metric, data.ctx)}
      {@const unit = unitOf(g.metric, data.ctx)}
      <li class={p.status}>
        <button type="button" onclick={() => open(g.id)} title="{STATUS_LABELS[p.status]} · {p.pct} %">
          <span class="top"><b>{g.name}</b><span class="v">{formatGoalValue(v, money, unit)} / {formatGoalValue(g.target, money, unit)}</span></span>
          <span class="bar"><span style:width="{p.pct}%"></span>
            {#if p.expected !== null && p.status !== "done" && p.status !== "missed"}<i style:left="{Math.min(100, (p.expected / g.target) * 100)}%"></i>{/if}
          </span>
          <span class="st">{STATUS_LABELS[p.status]}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .muted { color: var(--text-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  li { --st: var(--accent); }
  li.done, li.ahead { --st: var(--ok); }
  li.behind { --st: var(--warn); }
  li.missed { --st: var(--error); }
  button { width: 100%; display: flex; flex-direction: column; gap: 4px; padding: 0; border: none; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
  .top { display: flex; align-items: baseline; gap: 8px; }
  .top b { flex: 1; min-width: 0; font-weight: 600; font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .v { font-size: var(--fs-xs); color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar { position: relative; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 10%, transparent); }
  .bar > span { position: absolute; inset: 0 auto 0 0; border-radius: 3px; background: var(--st); }
  .bar i { position: absolute; top: -2px; bottom: -2px; width: 2px; margin-left: -1px; background: var(--text); opacity: 0.6; border-radius: 1px; }
  .st { font-size: var(--fs-2xs); color: color-mix(in srgb, var(--st) 80%, var(--text)); }
  button:hover b { color: var(--accent); }
</style>
