<script lang="ts">
  import { addLink } from "../../lib/db/links";
  import Icon from "../Icon.svelte";
  import GoalDialog from "./GoalDialog.svelte";
  import GoalDetail from "./GoalDetail.svelte";
  import type { Task } from "../../lib/db/tasks";
  import { app, done, guard } from "../../lib/app.svelte";
  import { setManualValue } from "../../lib/db/goals";
  import { clock } from "../../lib/now.svelte";
  import { daysLeftLabel, formatGoalValue, goalPace, PERIODS, STATUS_LABELS, type LifeGoal } from "../../lib/goals/goals";
  import { isMoneyGoal, sourceLabel, unitOf, type GoalContext } from "../../lib/goals/describe";
  import { loadGoals } from "../../lib/goals/values";
  import { formatCell } from "../../lib/tables/tables";
  import type { IconName } from "../../lib/ui/iconNames";

  // Projets › Objectifs: each goal with its number (read from habits,
  // Finance, Tableaux, tasks, or counted by hand), its bar with the mark
  // where it should be today, and whether it is on track.
  let goals = $state<LifeGoal[]>([]);
  let values = $state<Record<string, number>>({});
  let ctx = $state<GoalContext>({ categories: [], subs: [], tables: [], columns: [], projects: [] });
  let loaded = $state(false);
  let steps = $state<Task[]>([]);
  let editing = $state<{ goal: LifeGoal | null; start?: Partial<LifeGoal>; parentId?: string } | null>(null);
  let openId = $state<string | null>(null);
  const top = $derived(goals.filter((g) => !g.parentId));
  // A rhythm opens the plan of its goal.
  const open = $derived(top.find((g) => g.id === openId) ?? top.find((g) => g.id === goals.find((x) => x.id === openId)?.parentId) ?? null);

  // A goal asked from elsewhere (home block), or one to create (from an idea).
  let linkTo: import("../../lib/links/links").LinkRef | null = null;
  $effect(() => {
    if (app.openGoalId) {
      openId = app.openGoalId;
      app.openGoalId = null;
    }
    if (app.goalDraft) {
      linkTo = app.goalDraft.linkTo ?? null;
      editing = { goal: null, start: { name: app.goalDraft.name, period: "total" } };
      app.goalDraft = null;
    }
  });
  async function saved(id?: string) {
    editing = null;
    if (id && linkTo) {
      const l = linkTo;
      linkTo = null;
      await guard(() => addLink({ kind: "goal", id }, l));
      app.linksVersion++;
    }
  }

  $effect(() => {
    void app.goalsVersion;
    void app.tablesVersion;
    void app.financeVersion;
    void app.recent;
    void app.tasks;
    const base = { categories: app.categories, subs: app.habitSubs, projects: app.projects };
    guard(() => loadGoals(clock.today, base)).then((r) => {
      if (!r) return;
      ({ goals, values, ctx, steps } = r);
      loaded = true;
    });
  });

  const ICON: Record<LifeGoal["metric"]["kind"], IconName> = { habit: "flame", income: "wallet", rows: "sheet", tasks: "list-checks", manual: "target" };

  async function bump(g: LifeGoal, d: number) {
    const next = Math.max(0, (values[g.id] ?? 0) + d);
    values = { ...values, [g.id]: next };
    if (await done(() => setManualValue(g.id, next))) app.goalsVersion++;
  }

  const crm = $derived(ctx.tables.find((t) => ctx.columns.some((c) => c.tableId === t.id && c.type === "choice" && c.choices.some((x) => x.closed))));
  const sport = $derived(app.categories.find((c) => !c.isSystem && /sport/i.test(c.name)) ?? app.categories.find((c) => !c.isSystem));
  // Ideas for a first goal, from what exists.
  const ideas = $derived.by(() => {
    const list: { label: string; start: Partial<LifeGoal> }[] = [];
    if (crm) {
      const step = ctx.columns.find((c) => c.tableId === crm.id && c.type === "choice" && c.choices.some((x) => x.closed))!;
      const won = step.choices.find((x) => x.closed)!.value;
      list.push({ label: `10 « ${won} » dans ${crm.name}`, start: { metric: { kind: "rows", tableId: crm.id, columnId: step.id, value: won, sumColumnId: null }, target: 10, period: "total" } });
    }
    list.push({ label: "2 000 € de revenus par mois", start: { metric: { kind: "income" }, target: 2000, period: "month" } });
    if (sport) list.push({ label: `${sport.name} 3 fois par semaine`, start: { metric: { kind: "habit", habitId: sport.id, subId: null, field: "count" }, target: 3, period: "week" } });
    list.push({ label: "Lire 12 livres cette année", start: { name: "Lire 12 livres", metric: { kind: "manual", unit: "livres" }, target: 12, period: "total" } });
    return list;
  });
</script>

<div class="goals">
  {#if open}
    <GoalDetail goal={open} {goals} {values} {ctx} {steps} onback={() => (openId = null)}
      onedit={(g, parentId) => (editing = g ? { goal: g } : { goal: null, parentId, start: { period: "week" } })} />
  {:else}
  <div class="toolbar">
    <p class="intro">Des objectifs qui se remplissent tout seuls avec tes habitudes, ta finance, tes tableaux et tes tâches.</p>
    <span class="grow"></span>
    <button type="button" class="ui-btn primary" onclick={() => (editing = { goal: null })}><Icon name="plus" size={15} /> Nouvel objectif</button>
  </div>

  {#if !loaded}
    <p class="muted">…</p>
  {:else if !top.length}
    <div class="empty glass">
      <Icon name="goal" size={28} />
      <b>Aucun objectif</b>
      <p>Par exemple :</p>
      <div class="ideas">
        {#each ideas as i (i.label)}
          <button type="button" class="ui-chip" onclick={() => (editing = { goal: null, start: i.start })}><Icon name="plus" size={12} /> {i.label}</button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="cards">
      {#each top as g, i (g.id)}
        {@const v = values[g.id] ?? 0}
        {@const p = goalPace(g, v, clock.today)}
        {@const money = isMoneyGoal(g.metric, ctx)}
        {@const unit = unitOf(g.metric, ctx)}
        {@const rs = goals.filter((x) => x.parentId === g.id)}
        {@const st = steps.filter((t) => t.goalId === g.id)}
        {@const next = st.find((t) => t.status !== "done")}
        <div class="card glass anim-rise {p.status}" style:animation-delay="{i * 40}ms" role="button" tabindex="0" title="Voir le plan"
          onclick={() => (openId = g.id)} onkeydown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) openId = g.id; }}>
          <header>
            <span class="ic"><Icon name={ICON[g.metric.kind]} size={16} /></span>
            <h3>{g.name}</h3>
            <span class="status">{#if p.status === "done"}<Icon name="check" size={12} />{/if}{STATUS_LABELS[p.status]}</span>
            <button type="button" class="ui-btn ghost icon sm" onclick={(e) => { e.stopPropagation(); editing = { goal: g }; }} aria-label="Modifier {g.name}" title="Modifier"><Icon name="pencil" size={13} /></button>
          </header>
          <p class="val"><b>{formatGoalValue(v, money, unit)}</b> <span>/ {formatGoalValue(g.target, money, unit)}</span></p>
          <div class="bar" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label="{p.pct} %">
            <span style:width="{p.pct}%"></span>
            {#if p.expected !== null && p.status !== "done" && p.status !== "missed"}
              <i style:left="{Math.min(100, (p.expected / g.target) * 100)}%" title="Où tu devrais en être aujourd'hui : {formatGoalValue(Math.round(p.expected * 10) / 10, money, unit)}"></i>
            {/if}
          </div>
          <p class="meta">
            <span>{p.pct} %</span>
            <span>·</span>
            <span>{g.period === "total" ? (g.dueDay ? `d'ici le ${formatCell("date", g.dueDay, clock.today)}` : "sans date limite") : PERIODS.find((x) => x.value === g.period)?.short}</span>
            {#if p.daysLeft !== null && p.status !== "done"}<span>· {daysLeftLabel(p.daysLeft)}</span>{/if}
          </p>
          <p class="src">{sourceLabel(g.metric, ctx)}</p>
          <p class="planline" class:none={!rs.length && !st.length}>
            <Icon name="list-checks" size={12} />
            <span>{#if rs.length || st.length}Plan : {rs.length ? `${rs.length} rythme${rs.length > 1 ? "s" : ""}` : ""}{rs.length && st.length ? " · " : ""}{st.length ? `${st.filter((t) => t.status === "done").length}/${st.length} étapes` : ""}{next ? ` · ensuite : ${next.title}` : ""}{:else}Pas encore de plan : clique pour en faire un{/if}</span>
          </p>
          {#if g.metric.kind === "manual"}
            <div class="manual">
              <button type="button" class="ui-btn sm" onclick={(e) => { e.stopPropagation(); bump(g, -1); }} disabled={v <= 0} aria-label="Moins un">−1</button>
              <button type="button" class="ui-btn sm primary" onclick={(e) => { e.stopPropagation(); bump(g, 1); }} aria-label="Plus un">+1</button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
  {/if}
</div>

{#if editing}
  <GoalDialog goal={editing.goal} start={editing.start ?? null} parentId={editing.parentId ?? null} {ctx} onclose={() => { editing = null; linkTo = null; }} onsaved={saved} />
{/if}

<style>
  .goals { display: flex; flex-direction: column; gap: var(--sp-3); min-height: 0; }
  .toolbar { display: flex; align-items: center; gap: 10px; }
  .intro { margin: 0; font-size: var(--fs-sm); color: var(--text-2); }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px; border-radius: var(--radius); text-align: center; color: var(--text-2); }
  .empty p { margin: 0; font-size: var(--fs-sm); color: var(--text-muted); }
  .ideas { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; max-width: 620px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--sp-3); align-content: start; }
  .card { --st: var(--accent); display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; border-radius: var(--radius); }
  .card.done { --st: var(--ok); }
  .card.ahead { --st: var(--ok); }
  .card.behind { --st: var(--warn); }
  .card.missed { --st: var(--error); }
  .card.open { --st: var(--accent); }
  header { display: flex; align-items: flex-start; gap: 8px; }
  header .status, header .ui-btn { margin-top: 3px; }
  .ic { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: color-mix(in srgb, var(--st) 16%, transparent); color: var(--st); flex-shrink: 0; }
  h3 {
    flex: 1; min-width: 0; margin: 4px 0 0; font-size: var(--fs-md); line-height: 1.3; overflow: hidden; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
  }
  .status {
    display: inline-flex; align-items: center; gap: 3px; padding: 1px 8px; border-radius: var(--r-pill); font-size: var(--fs-2xs); font-weight: 600; white-space: nowrap;
    color: color-mix(in srgb, var(--st) 80%, var(--text)); background: color-mix(in srgb, var(--st) 16%, transparent);
  }
  .val { margin: 4px 0 0; }
  .val b { font: 600 var(--fs-2xl) / 1.1 var(--font); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .val span { color: var(--text-muted); font-size: var(--fs-sm); }
  .bar { position: relative; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--text) 10%, transparent); }
  .bar span { position: absolute; inset: 0 auto 0 0; border-radius: 4px; background: var(--st); transition: width var(--dur-3) var(--ease); }
  .bar i { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--text); opacity: 0.7; }
  .meta { margin: 0; display: flex; gap: 5px; flex-wrap: wrap; font-size: var(--fs-xs); color: var(--text-2); }
  .src { margin: 0; font-size: var(--fs-2xs); color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .manual { display: flex; gap: 6px; margin-top: 4px; }
  .card { cursor: pointer; transition: transform var(--dur-2) var(--ease), border-color var(--dur-2); }
  .card:hover { transform: translateY(-2px); }
  .card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .planline { margin: 2px 0 0; display: flex; align-items: center; gap: 6px; font-size: var(--fs-xs); color: var(--text-2); min-width: 0; }
  .planline span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .planline :global(svg) { flex-shrink: 0; color: var(--accent); }
  .planline.none { color: var(--text-muted); font-style: italic; }
</style>
