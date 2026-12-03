<script lang="ts">
  import Icon from "../Icon.svelte";
  import Select from "../Select.svelte";
  import HabitPicker from "../HabitPicker.svelte";
  import { app, done, guard, say } from "../../lib/app.svelte";
  import { portal } from "../../lib/ui/portal";
  import { focusOnMount } from "../../lib/ui/focus";
  import { addGoal, deleteGoal, restoreGoal, updateGoal } from "../../lib/db/goals";
  import { goalMetrics } from "../../lib/projects/modules";
  import { editText, normalizeCell, parseNumber } from "../../lib/tables/tables";
  import { isStateMetric, PERIODS, type GoalMetric, type GoalPeriod, type LifeGoal } from "../../lib/goals/goals";
  import { isMoneyGoal, suggestName, unitOf, type GoalContext } from "../../lib/goals/describe";
  import { today } from "../../lib/dates";
  import type { IconName } from "../../lib/ui/iconNames";

  // A goal: what is counted (habit, incomes, table rows, tasks done, by
  // hand), the number to reach, and per week / month / year or by a date.
  let { goal = null, ctx, start = null, parentId = null, onclose, onsaved }: {
    goal?: LifeGoal | null;
    ctx: GoalContext;
    /** A rhythm of this goal (part of its plan). */
    parentId?: string | null;
    /** A first goal from a suggestion. */
    start?: Partial<LifeGoal> | null;
    onclose: () => void;
    /** The id of the goal (new or edited). */
    onsaved: (id?: string) => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const init = goal ?? start;
  type Kind = GoalMetric["kind"];
  // svelte-ignore state_referenced_locally
  let kind = $state<Kind>(init?.metric?.kind ?? "habit");
  // svelte-ignore state_referenced_locally
  let name = $state(goal?.name ?? start?.name ?? "");
  // svelte-ignore state_referenced_locally
  let target = $state(init?.target ? String(init.target).replace(".", ",") : "");
  // svelte-ignore state_referenced_locally
  let period = $state<GoalPeriod>(init?.period ?? "month");
  // svelte-ignore state_referenced_locally
  let due = $state(init?.dueDay ? editText("date", init.dueDay) : "");

  const m0 = init?.metric;
  // svelte-ignore state_referenced_locally
  let habitId = $state<string | null>(m0?.kind === "habit" ? m0.habitId : null);
  // svelte-ignore state_referenced_locally
  let subId = $state<string | null>(m0?.kind === "habit" ? m0.subId : null);
  // svelte-ignore state_referenced_locally
  let field = $state(m0?.kind === "habit" ? m0.field : "count");
  // svelte-ignore state_referenced_locally
  let tableId = $state(m0?.kind === "rows" ? m0.tableId : ctx.tables[0]?.id ?? "");
  // svelte-ignore state_referenced_locally
  let columnId = $state(m0?.kind === "rows" ? m0.columnId ?? "" : "");
  // svelte-ignore state_referenced_locally
  let value = $state(m0?.kind === "rows" ? m0.value ?? "" : "");
  // svelte-ignore state_referenced_locally
  let sumColumnId = $state(m0?.kind === "rows" ? m0.sumColumnId ?? "" : "");
  // svelte-ignore state_referenced_locally
  let projectId = $state(m0?.kind === "tasks" ? m0.projectId ?? "" : "");
  // svelte-ignore state_referenced_locally
  let unit = $state(m0?.kind === "manual" ? m0.unit : "");
  let confirmDelete = $state(false);

  const KINDS: { kind: Kind; label: string; icon: IconName }[] = [
    { kind: "habit", label: "Une habitude", icon: "flame" },
    { kind: "income", label: "Mes revenus", icon: "wallet" },
    { kind: "rows", label: "Un tableau", icon: "sheet" },
    { kind: "tasks", label: "Tâches faites", icon: "list-checks" },
    { kind: "manual", label: "À la main", icon: "pencil" },
  ];

  const habit = $derived(ctx.categories.find((c) => c.id === habitId));
  const tableCols = $derived(ctx.columns.filter((c) => c.tableId === tableId));
  const filterCol = $derived(tableCols.find((c) => c.id === columnId));
  // A table with a "Signé"-like step: suggest it.
  $effect(() => {
    if (kind !== "rows" || columnId || !tableCols.length) return;
    const step = tableCols.find((c) => c.type === "choice" && c.choices.some((x) => x.closed));
    if (step) {
      columnId = step.id;
      value = step.choices.find((x) => x.closed)?.value ?? "";
    }
  });

  const metric = $derived<GoalMetric | null>(
    kind === "habit" ? (habitId ? { kind, habitId, subId, field } : null)
    : kind === "income" ? { kind }
    : kind === "rows" ? (tableId ? { kind, tableId, columnId: columnId || null, value: columnId ? value : null, sumColumnId: sumColumnId || null } : null)
    : kind === "tasks" ? { kind, projectId: projectId || null }
    : { kind: "manual", unit: unit.trim() },
  );
  const stateOnly = $derived(metric ? isStateMetric(metric) : false);
  // Rows and "by hand" count what exists: no week or month.
  const periodShown = $derived<GoalPeriod>(stateOnly ? "total" : period);
  const targetNum = $derived(parseNumber(target));
  const dueDay = $derived(due.trim() ? normalizeCell("date", due) : "");
  const dueOk = $derived(!due.trim() || /^\d{4}-\d{2}-\d{2}$/.test(dueDay));
  const money = $derived(metric ? isMoneyGoal(metric, ctx) : false);
  const unitShown = $derived(money ? "€" : metric ? unitOf(metric, ctx) || (kind === "rows" ? "lignes" : kind === "habit" ? "fois" : "") : "");
  const valid = $derived(!!metric && targetNum !== null && targetNum > 0 && dueOk);

  async function save() {
    if (!valid || !metric || targetNum === null) return;
    const input = {
      name: name.trim() || suggestName(metric, targetNum, periodShown, ctx),
      metric, target: targetNum, period: periodShown,
      startDay: goal?.startDay ?? today(),
      dueDay: periodShown === "total" && dueDay ? dueDay : null,
      parentId: goal?.parentId ?? parentId,
    };
    let id = goal?.id;
    if (!(await done(async () => { if (goal) await updateGoal(goal.id, input); else id = await addGoal(input); }))) return;
    app.goalsVersion++;
    say(goal ? "Objectif modifié." : "Objectif créé.", "ok");
    onsaved(id);
  }
  async function remove() {
    const g = goal;
    if (!g || !(await done(() => deleteGoal(g.id)))) return;
    app.goalsVersion++;
    say(`« ${g.name} » supprimé.`, "ok", { label: "Annuler", run: () => guard(async () => { await restoreGoal(g.id); app.goalsVersion++; }) });
    onsaved();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong scrolls" role="dialog" aria-modal="true" aria-labelledby="goal-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <h2 id="goal-title">{goal?.parentId || parentId ? (goal ? "Modifier le rythme" : "Nouveau rythme du plan") : goal ? "Modifier l'objectif" : "Nouvel objectif"}</h2>
    <form onsubmit={(e) => { e.preventDefault(); save(); }}>
      <span class="label">Ce qui compte</span>
      <div class="kinds">
        {#each KINDS as k (k.kind)}
          <button type="button" class:on={kind === k.kind} aria-pressed={kind === k.kind} onclick={() => (kind = k.kind)}>
            <Icon name={k.icon} size={16} /><span>{k.label}</span>
          </button>
        {/each}
      </div>

      {#if kind === "habit"}
        <div class="row">
          <div class="field"><span class="label">Habitude</span>
            <HabitPicker label="Habitude" none="" {habitId} {subId} onchange={(h, s) => { habitId = h; subId = s; field = "count"; }} />
          </div>
          {#if habit}
            <div class="field"><span class="label">Mesure</span>
              <Select label="Mesure" value={field} options={goalMetrics(habit).map((f) => ({ value: f.field, label: f.label }))} onchange={(v) => (field = v)} />
            </div>
          {/if}
        </div>
      {:else if kind === "income"}
        <p class="hint">Les revenus de Finance (opérations et revenus mensuels déjà arrivés) sur la période : ton chiffre d'affaires.</p>
      {:else if kind === "rows"}
        {#if !ctx.tables.length}
          <p class="hint">Aucun tableau pour l'instant : crée « Clients & prospects » dans Tableaux.</p>
        {:else}
          <div class="row">
            <div class="field"><span class="label">Tableau</span>
              <Select label="Tableau" value={tableId} options={ctx.tables.map((t) => ({ value: t.id, label: t.name }))}
                onchange={(v) => { tableId = v; columnId = ""; value = ""; sumColumnId = ""; }} />
            </div>
            <div class="field"><span class="label">Lignes</span>
              <Select label="Lignes" value={columnId} onchange={(v) => { columnId = v; value = ""; }}
                options={[{ value: "", label: "Toutes" }, ...tableCols.filter((c) => c.type === "choice").map((c) => ({ value: c.id, label: `Selon ${c.name}` }))]} />
            </div>
            {#if filterCol}
              <div class="field"><span class="label">{filterCol.name}</span>
                <Select label={filterCol.name} value={value} options={filterCol.choices.map((c) => ({ value: c.value, label: c.value, color: c.color }))} onchange={(v) => (value = v)} />
              </div>
            {/if}
          </div>
          <div class="field"><span class="label">Compter</span>
            <Select label="Compter" value={sumColumnId} onchange={(v) => (sumColumnId = v)}
              options={[{ value: "", label: "Le nombre de lignes" }, ...tableCols.filter((c) => c.type === "money" || c.type === "number").map((c) => ({ value: c.id, label: `La somme de « ${c.name} »` }))]} />
          </div>
        {/if}
      {:else if kind === "tasks"}
        <div class="field"><span class="label">Projet</span>
          <Select label="Projet" value={projectId} onchange={(v) => (projectId = v)}
            options={[{ value: "", label: "Toutes les tâches" }, ...ctx.projects.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
      {:else}
        <div class="field"><span class="label">Unité <small>(facultatif)</small></span>
          <input bind:value={unit} placeholder="livres, km, candidatures…" maxlength="20" />
        </div>
        <p class="hint">Tu fais avancer le compteur toi-même avec + et −.</p>
      {/if}

      <div class="row">
        <div class="field narrow"><span class="label">À atteindre</span>
          <div class="num"><input bind:value={target} inputmode="decimal" placeholder="10" use:focusOnMount /><em>{unitShown}</em></div>
        </div>
        <div class="field"><span class="label">Période</span>
          {#if stateOnly}
            <p class="fixed">Ce qui existe maintenant{dueDay && dueOk ? "" : ", sans date limite"}</p>
          {:else}
            <div class="ui-seg" role="radiogroup" aria-label="Période">
              {#each PERIODS as p (p.value)}
                <button type="button" role="radio" aria-checked={period === p.value} onclick={() => (period = p.value)}>{p.value === "total" ? "Jusqu'à une date" : p.label}</button>
              {/each}
            </div>
          {/if}
        </div>
      </div>
      {#if periodShown === "total"}
        <div class="field"><span class="label">Date limite <small>(facultatif : donne le rythme à tenir)</small></span>
          <input bind:value={due} placeholder="30/06/2027, 31/12…" class:bad={!dueOk} />
        </div>
      {/if}
      <div class="field"><span class="label">Nom <small>(facultatif)</small></span>
        <input bind:value={name} placeholder={metric && targetNum ? suggestName(metric, targetNum, periodShown, ctx) : "Ex. 10 clients signés d'ici juin"} maxlength="80" />
      </div>

      <div class="actions">
        {#if goal}
          {#if confirmDelete}
            <button type="button" class="ui-btn danger" onclick={remove}>Oui, supprimer</button>
          {:else}
            <button type="button" class="ui-btn ghost danger" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={14} /> Supprimer</button>
          {/if}
        {/if}
        <span class="grow"></span>
        <button type="button" class="ui-btn" onclick={onclose}>Annuler</button>
        <button type="submit" class="ui-btn primary" disabled={!valid}>{goal ? "Enregistrer" : "Créer l'objectif"}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 6vh; }
  .dialog { width: min(600px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 88vh; overflow: auto; }
  h2 { margin: 0 0 10px; font-size: var(--fs-lg); }
  form { display: flex; flex-direction: column; gap: 10px; }
  .label { display: block; color: var(--text-muted); font-size: var(--fs-xs); margin-bottom: 4px; }
  .label small { opacity: 0.8; }
  .kinds { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
  .kinds button {
    display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 10px 4px; border-radius: var(--r-md);
    border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font: inherit; font-size: var(--fs-xs); cursor: pointer; text-align: center;
  }
  .kinds button:hover { color: var(--text); border-color: color-mix(in srgb, var(--accent) 50%, transparent); }
  .kinds button.on { color: var(--text); border-color: var(--accent); background: var(--accent-soft); }
  .kinds button.on :global(svg) { color: var(--accent); }
  .row { display: flex; gap: 10px; flex-wrap: wrap; }
  .field { display: flex; flex-direction: column; flex: 1; min-width: 160px; }
  .field.narrow { flex: 0 0 160px; min-width: 0; }
  .field :global(.select), .field :global(.trigger) { width: 100%; }
  input {
    width: 100%; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface);
    color: var(--text); font: inherit; outline: none;
  }
  input:focus { border-color: var(--accent); }
  input.bad { border-color: var(--error); }
  .num { position: relative; display: flex; }
  .num input { font-weight: 600; padding-right: 52px; font-variant-numeric: tabular-nums; }
  .num em { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-style: normal; font-size: var(--fs-xs); color: var(--text-muted); max-width: 46px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fixed { margin: 0; min-height: 36px; display: flex; align-items: center; font-size: var(--fs-sm); color: var(--text-2); }
  .hint { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .grow { flex: 1; }
  .danger { color: var(--error); }
  @media (max-width: 560px) { .kinds { grid-template-columns: repeat(3, 1fr); } }
</style>
