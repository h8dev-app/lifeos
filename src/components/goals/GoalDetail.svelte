<script lang="ts">
  import LinksBox from "../links/LinksBox.svelte";
  import Icon from "../Icon.svelte";
  import { app, done, guard, reloadEntries, reloadTasks, say } from "../../lib/app.svelte";
  import { setWhy } from "../../lib/db/goals";
  import { checkIn } from "../../lib/db/habits";
  import { deleteTask, setTaskDone, type Task } from "../../lib/db/tasks";
  import { listRows } from "../../lib/db/tables";
  import { getProvider } from "../../lib/ai/registry";
  import { formatDay } from "../../lib/dates";
  import { clock } from "../../lib/now.svelte";
  import { focusOnMount } from "../../lib/ui/focus";
  import {
    daysLeftLabel, formatGoalValue, goalPace, neededRhythm, PERIODS, rhythmText, STATUS_LABELS, stepConversion, type LifeGoal,
  } from "../../lib/goals/goals";
  import { isMoneyGoal, sourceLabel, unitOf, type GoalContext } from "../../lib/goals/describe";
  import { addRhythm, addStep } from "../../lib/goals/plan";
  import { parsePlan, PLAN_SCHEMA, PLAN_SYSTEM_PROMPT, planUserPrompt, type PlanSuggestion } from "../../lib/goals/aiPlan";
  import { formatCell, type Row } from "../../lib/tables/tables";
  import type { IconName } from "../../lib/ui/iconNames";
  import { slugify } from "../../lib/parsing/slash";

  // One goal and its plan: why it matters, the pace needed (counted
  // backwards from the deadline), the rhythms (habits done every week or
  // month) and the steps (tasks done once). The AI can propose a plan.
  let { goal, goals, values, ctx, steps, onback, onedit }: {
    goal: LifeGoal;
    goals: LifeGoal[];
    values: Record<string, number>;
    ctx: GoalContext;
    steps: Task[];
    onback: () => void;
    /** Edit a goal (this one, or a rhythm); `parentId` for a new rhythm. */
    onedit: (g: LifeGoal | null, parentId?: string) => void;
  } = $props();

  const ICON: Record<LifeGoal["metric"]["kind"], IconName> = { habit: "flame", income: "wallet", rows: "sheet", tasks: "list-checks", manual: "target" };
  const value = $derived(values[goal.id] ?? 0);
  const pace = $derived(goalPace(goal, value, clock.today));
  const money = $derived(isMoneyGoal(goal.metric, ctx));
  const unit = $derived(unitOf(goal.metric, ctx));
  const fmt = (n: number) => formatGoalValue(n, money, unit);
  const rhythms = $derived(goals.filter((g) => g.parentId === goal.id));
  const mySteps = $derived(steps.filter((t) => t.goalId === goal.id));
  const stepsDone = $derived(mySteps.filter((t) => t.status === "done").length);

  // ------------------------------------------------------------ backwards
  const remaining = $derived(Math.max(0, goal.target - value));
  const need = $derived(neededRhythm(remaining, pace.daysLeft, money));
  // A table goal at a final step ("Signé"): how many prospects that means.
  let rows = $state<Row[]>([]);
  $effect(() => {
    const m = goal.metric;
    void app.tablesVersion;
    if (m.kind !== "rows" || !m.columnId) { rows = []; return; }
    guard(() => listRows(m.tableId)).then((r) => { if (r) rows = r; });
  });
  const funnel = $derived.by(() => {
    const m = goal.metric;
    if (m.kind !== "rows" || !m.columnId || !m.value || m.sumColumnId || remaining <= 0) return null;
    const col = ctx.columns.find((c) => c.id === m.columnId);
    const closed = col?.choices.filter((c) => c.closed).map((c) => c.value) ?? [];
    if (!col || !closed.includes(m.value)) return null;
    const conv = stepConversion(rows, col.id, m.value, closed);
    const rate = conv.rate ?? 0.25;
    const prospects = Math.ceil(remaining / Math.max(rate, 0.01));
    const perWeek = pace.daysLeft !== null && pace.daysLeft >= 0 ? Math.max(1, Math.ceil((prospects / (pace.daysLeft + 1)) * 7)) : null;
    return { conv, rate, prospects, perWeek, rhythm: neededRhythm(prospects, pace.daysLeft) };
  });

  // ------------------------------------------------------------ why
  // svelte-ignore state_referenced_locally
  let why = $state(goal.why);
  async function saveWhy() {
    if (why.trim() === goal.why) return;
    if (await done(() => setWhy(goal.id, why))) app.goalsVersion++;
  }

  // ------------------------------------------------------------ rhythms
  let rForm = $state<{ action: string; count: string; per: "week" | "month" } | null>(null);
  async function submitRhythm() {
    const f = rForm;
    if (!f) return;
    if (await done(() => addRhythm(goal, f.action, f.per, Number(f.count) || 1))) {
      rForm = null;
      say("Rythme ajouté au plan.", "ok");
    }
  }
  async function plusOne(g: LifeGoal) {
    const m = g.metric;
    if (m.kind !== "habit") return;
    if (await done(async () => { await checkIn(m.habitId, m.subId); await reloadEntries(); })) say(`${g.name.split(" ")[0]} +1`, "ok");
  }

  // ------------------------------------------------------------ steps
  let stepText = $state("");
  async function submitStep() {
    if (!stepText.trim()) return;
    const t = stepText;
    if (await done(() => addStep(goal, t))) { stepText = ""; app.goalsVersion++; }
  }
  async function toggleStep(t: Task) {
    if (await done(async () => { await setTaskDone(t.id, t.status !== "done"); await reloadTasks(); })) app.goalsVersion++;
  }
  async function removeStep(t: Task) {
    if (!(await done(async () => { await deleteTask(t.id); await reloadTasks(); }))) return;
    app.goalsVersion++;
    say("Étape retirée.", "ok");
  }

  // ------------------------------------------------------------ AI
  let ai = $state<"idle" | "confirm" | "busy">("idle");
  let proposal = $state<PlanSuggestion | null>(null);
  let pickSteps = $state<boolean[]>([]);
  let pickRhythms = $state<boolean[]>([]);
  const provider = $derived(getProvider(app.settings));
  const whenText = $derived(goal.period === "total" ? (goal.dueDay ? `d'ici le ${formatCell("date", goal.dueDay, clock.today)}` : "sans date limite") : PERIODS.find((p) => p.value === goal.period)!.label.toLowerCase());

  async function askAi() {
    // Nothing leaves the computer without a click: a cloud AI asks first.
    if (provider.id !== "ollama" && ai !== "confirm") { ai = "confirm"; return; }
    ai = "busy";
    try {
      const st = await provider.status();
      if (!st.ok) throw new Error(st.reason);
      const existing = [...mySteps.map((t) => t.title), ...rhythms.map((r) => r.name.split(" ")[0])];
      const raw = await provider.json(PLAN_SYSTEM_PROMPT, planUserPrompt({
        name: goal.name, why: goal.why, value: fmt(value), target: fmt(goal.target), when: whenText,
        source: sourceLabel(goal.metric, ctx), steps: mySteps.map((t) => t.title), rhythms: rhythms.map((r) => r.name), today: clock.today,
      }), PLAN_SCHEMA);
      proposal = parsePlan(raw, existing);
      pickSteps = proposal.steps.map(() => true);
      pickRhythms = proposal.rhythms.map(() => true);
      if (!proposal.steps.length && !proposal.rhythms.length) say("L'IA n'a rien proposé de nouveau.", "info");
    } catch (e) {
      say(`Plan impossible : ${e instanceof Error ? e.message : e}`, "error");
    } finally {
      ai = "idle";
    }
  }
  async function acceptProposal() {
    const p = proposal;
    if (!p) return;
    const ok = await done(async () => {
      for (const [i, s] of p.steps.entries()) if (pickSteps[i]) await addStep(goal, s);
      for (const [i, r] of p.rhythms.entries()) if (pickRhythms[i]) await addRhythm(goal, r.action, r.per, r.count);
    });
    proposal = null;
    app.goalsVersion++;
    if (ok) say("Plan ajouté.", "ok");
  }
</script>

<div class="detail">
  <div class="top">
    <button type="button" class="ui-btn ghost sm" onclick={onback}><Icon name="chevron-left" size={15} /> Objectifs</button>
    <span class="grow"></span>
    <button type="button" class="ui-btn sm" onclick={() => onedit(goal)}><Icon name="pencil" size={13} /> Modifier</button>
  </div>

  <section class="hero glass {pace.status}">
    <div class="h1">
      <span class="ic"><Icon name={ICON[goal.metric.kind]} size={18} /></span>
      <h2>{goal.name}</h2>
      <span class="status">{#if pace.status === "done"}<Icon name="check" size={12} />{/if}{STATUS_LABELS[pace.status]}</span>
    </div>
    <p class="val"><b>{fmt(value)}</b> <span>/ {fmt(goal.target)}</span></p>
    <div class="bar"><span style:width="{pace.pct}%"></span>
      {#if pace.expected !== null && pace.status !== "done" && pace.status !== "missed"}<i style:left="{Math.min(100, (pace.expected / goal.target) * 100)}%" title="Où tu devrais en être aujourd'hui"></i>{/if}
    </div>
    <p class="meta">{pace.pct} % · {whenText}{#if pace.daysLeft !== null && pace.status !== "done"}{" · "}{daysLeftLabel(pace.daysLeft)}{/if}{" · "}<span class="src">{sourceLabel(goal.metric, ctx)}</span></p>
    <div class="glinks"><LinksBox self={{ kind: "goal", id: goal.id }} hide={["task"]} /></div>
    <label class="why">
      <span>Pourquoi ?</span>
      <input bind:value={why} onblur={saveWhy} onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        placeholder="Ce que ça va changer pour toi (ex. vivre de mon activité)" maxlength="200" />
    </label>
  </section>

  <div class="plan">
    <section class="col">
      <h3>À rebours</h3>
      <div class="back glass">
        {#if pace.status === "done"}
          <p><b>Atteint.</b> Tu peux viser plus haut : <button type="button" class="link" onclick={() => onedit(goal)}>changer le chiffre</button>.</p>
        {:else if pace.status === "missed"}
          <p>La date est passée à {pace.pct} %. Repousse-la ou ajuste le chiffre : <button type="button" class="link" onclick={() => onedit(goal)}>modifier</button>.</p>
        {:else if !need}
          <p>Sans date limite, pas de rythme à calculer. <button type="button" class="link" onclick={() => onedit(goal)}>Ajoute une date</button> pour savoir quoi tenir chaque semaine.</p>
        {:else}
          <p>Il reste <b>{fmt(remaining)}</b> en {pace.daysLeft! + 1} jour{pace.daysLeft! > 0 ? "s" : ""} : <b>{rhythmText(need, money, unit)}</b>.</p>
          {#if funnel}
            <p>
              {#if funnel.conv.rate !== null}
                Tu signes {funnel.conv.won} sur {funnel.conv.decided} ({Math.round(funnel.rate * 100)} %) de ceux qui ont tranché :
              {:else}
                Pas encore assez de lignes terminées pour ton taux. Si tu en signes 1 sur 4 :
              {/if}
              il te faut ~<b>{funnel.prospects} prospects</b> de plus{#if funnel.rhythm}, soit <b>{rhythmText(funnel.rhythm)}</b>{/if}.
            </p>
            {#if funnel.perWeek && !rhythms.some((r) => /prospect/i.test(r.name))}
              <button type="button" class="ui-btn sm primary" onclick={() => (rForm = { action: "Prospection", count: String(funnel.perWeek), per: "week" })}>
                <Icon name="plus" size={13} /> Prospection {funnel.perWeek} fois par semaine
              </button>
            {/if}
          {/if}
        {/if}
      </div>

      <h3>Rythmes <small>ce que tu fais chaque semaine ou chaque mois</small></h3>
      <ul class="rh">
        {#each rhythms as r (r.id)}
          {@const v = values[r.id] ?? 0}
          {@const p = goalPace(r, v, clock.today)}
          <li class={p.status}>
            <span class="rn"><b>{r.name}</b><small>{formatGoalValue(v, false)} / {r.target} · {STATUS_LABELS[p.status].toLowerCase()}</small></span>
            <span class="mini"><span style:width="{p.pct}%"></span></span>
            {#if r.metric.kind === "habit"}<button type="button" class="ui-btn sm primary" onclick={() => plusOne(r)} title="Je l'ai fait">+1</button>{/if}
            <button type="button" class="ui-btn ghost icon sm" onclick={() => onedit(r)} aria-label="Modifier {r.name}"><Icon name="pencil" size={12} /></button>
          </li>
        {/each}
      </ul>
      {#if rForm}
        <form class="rform" onsubmit={(e) => { e.preventDefault(); submitRhythm(); }}>
          <input bind:value={rForm.action} use:focusOnMount placeholder="Action (ex. Prospection)" aria-label="Action" />
          <input class="n" bind:value={rForm.count} inputmode="numeric" aria-label="Combien de fois" />
          <span>fois par</span>
          <div class="ui-seg sm" role="radiogroup" aria-label="Par">
            <button type="button" role="radio" aria-checked={rForm.per === "week"} onclick={() => (rForm!.per = "week")}>semaine</button>
            <button type="button" role="radio" aria-checked={rForm.per === "month"} onclick={() => (rForm!.per = "month")}>mois</button>
          </div>
          <button type="submit" class="ui-btn sm primary" disabled={!rForm.action.trim()}>Ajouter</button>
          <button type="button" class="ui-btn sm ghost" onclick={() => (rForm = null)}>Annuler</button>
        </form>
        <p class="hint">Chaque rythme est une habitude : +1 ici, sur l'Accueil ou avec /{slugify(rForm.action) || "prospection"}.</p>
      {:else}
        <div class="adds">
          <button type="button" class="add" onclick={() => (rForm = { action: "", count: "3", per: "week" })}><Icon name="plus" size={13} /> Ajouter un rythme</button>
          <button type="button" class="link small" onclick={() => onedit(null, goal.id)}>autre mesure…</button>
        </div>
      {/if}
    </section>

    <section class="col">
      <h3>Étapes <small>{mySteps.length ? `${stepsDone}/${mySteps.length} faites` : "les choses à faire une fois"}</small></h3>
      <ul class="steps">
        {#each mySteps as t (t.id)}
          <li class:done={t.status === "done"}>
            <button type="button" class="ui-check" role="checkbox" aria-checked={t.status === "done"} aria-label={t.title} onclick={() => toggleStep(t)}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M20 6 9 17l-5-5" /></svg>
            </button>
            <span class="st">{t.title}</span>
            {#if t.dueDate && t.status !== "done"}<span class="ui-badge" class:danger={t.dueDate < clock.today}>{formatDay(t.dueDate)}</span>{/if}
            <button type="button" class="ui-btn ghost icon sm del" onclick={() => removeStep(t)} aria-label="Retirer {t.title}"><Icon name="trash-2" size={12} /></button>
          </li>
        {/each}
      </ul>
      <form class="sform" onsubmit={(e) => { e.preventDefault(); submitStep(); }}>
        <Icon name="plus" size={14} />
        <input bind:value={stepText} placeholder="Ajouter une étape… (Refaire mon portfolio @vendredi)" aria-label="Nouvelle étape" />
      </form>
      <p class="hint">Les étapes sont aussi dans Tâches.</p>

      <div class="aibox">
        {#if proposal}
          <h3><Icon name="sparkles" size={14} /> Proposition</h3>
          {#if proposal.tip}<p class="tip">{proposal.tip}</p>{/if}
          {#if proposal.rhythms.length}<p class="ph">Rythmes</p>{/if}
          {#each proposal.rhythms as r, i (i)}
            <label class="pick"><input type="checkbox" bind:checked={pickRhythms[i]} /> {r.action} {r.count} fois par {r.per === "week" ? "semaine" : "mois"}</label>
          {/each}
          {#if proposal.steps.length}<p class="ph">Étapes</p>{/if}
          {#each proposal.steps as s, i (i)}
            <label class="pick"><input type="checkbox" bind:checked={pickSteps[i]} /> {s}</label>
          {/each}
          <div class="aiact">
            <button type="button" class="ui-btn sm primary" onclick={acceptProposal} disabled={!pickSteps.some(Boolean) && !pickRhythms.some(Boolean)}>Ajouter au plan</button>
            <button type="button" class="ui-btn sm ghost" onclick={() => (proposal = null)}>Laisser</button>
          </div>
        {:else if ai === "confirm"}
          <p class="tip">Envoyer à <b>{provider.label}</b> : le nom de l'objectif, son pourquoi, ses chiffres, sa date, ses étapes et rythmes. Rien d'autre.</p>
          <div class="aiact">
            <button type="button" class="ui-btn sm primary" onclick={askAi}>Envoyer</button>
            <button type="button" class="ui-btn sm ghost" onclick={() => (ai = "idle")}>Annuler</button>
          </div>
        {:else}
          <button type="button" class="ui-btn" onclick={askAi} disabled={ai === "busy"}>
            <Icon name="sparkles" size={14} /> {ai === "busy" ? "L'IA réfléchit…" : "Proposer un plan avec l'IA"}
          </button>
        {/if}
      </div>
    </section>
  </div>
</div>

<style>
  .detail { display: flex; flex-direction: column; gap: var(--sp-3); min-height: 0; overflow: auto; padding-bottom: 8px; }
  .top { display: flex; align-items: center; gap: 8px; }
  .grow { flex: 1; }
  .hero { --st: var(--accent); display: flex; flex-direction: column; gap: 6px; padding: 16px 18px; border-radius: var(--radius); }
  .hero.done, .hero.ahead { --st: var(--ok); }
  .hero.behind { --st: var(--warn); }
  .hero.missed { --st: var(--error); }
  .h1 { display: flex; align-items: center; gap: 10px; }
  .ic { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; background: color-mix(in srgb, var(--st) 16%, transparent); color: var(--st); flex-shrink: 0; }
  h2 { flex: 1; min-width: 0; margin: 0; font-size: var(--fs-xl); overflow-wrap: anywhere; }
  .status { display: inline-flex; align-items: center; gap: 3px; padding: 2px 9px; border-radius: var(--r-pill); font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; color: color-mix(in srgb, var(--st) 80%, var(--text)); background: color-mix(in srgb, var(--st) 16%, transparent); }
  .val { margin: 2px 0 0; }
  .val b { font: 600 32px / 1.1 var(--font); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .val span { color: var(--text-muted); }
  .bar { position: relative; height: 10px; border-radius: 5px; background: color-mix(in srgb, var(--text) 10%, transparent); }
  .bar span { position: absolute; inset: 0 auto 0 0; border-radius: 5px; background: var(--st); }
  .bar i { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--text); opacity: 0.7; border-radius: 1px; }
  .meta { margin: 0; font-size: var(--fs-sm); color: var(--text-2); }
  .meta .src { color: var(--text-muted); }
  .why { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
  .glinks { margin-top: 6px; }
  .why span { font-size: var(--fs-sm); font-weight: 600; color: var(--text-2); white-space: nowrap; }
  .why input { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 8px; border: 1px solid transparent; background: var(--surface); color: var(--text); font: inherit; font-style: italic; outline: none; }
  .why input:focus { border-color: var(--accent); font-style: normal; }
  .plan { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: var(--sp-3); align-items: start; }
  .col { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  h3 { margin: 6px 0 0; font-size: var(--fs-md); display: flex; align-items: baseline; gap: 8px; }
  h3 small { font-size: var(--fs-xs); font-weight: 400; color: var(--text-muted); }
  .back { padding: 12px 14px; border-radius: var(--r-md); display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
  .back p { margin: 0; font-size: var(--fs-sm); line-height: 1.5; color: var(--text-2); }
  .back b { color: var(--text); }
  .link { padding: 0; border: none; background: none; color: var(--accent); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .link.small { font-size: var(--fs-xs); color: var(--text-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .rh li { --st: var(--accent); display: flex; align-items: center; gap: 8px; padding: 7px 8px 7px 12px; border-radius: var(--r-sm); background: var(--surface); }
  .rh li.done, .rh li.ahead { --st: var(--ok); }
  .rh li.behind { --st: var(--warn); }
  .rn { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .rn b { font-weight: 600; font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rn small { font-size: var(--fs-2xs); color: var(--text-muted); }
  .mini { width: 70px; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 10%, transparent); overflow: hidden; flex-shrink: 0; }
  .mini span { display: block; height: 100%; background: var(--st); }
  .adds { display: flex; align-items: center; gap: 12px; }
  .add { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: var(--r-md); border: 1px dashed var(--border); background: none; color: var(--text-2); font: 500 var(--fs-sm) var(--font); cursor: pointer; }
  .add:hover { color: var(--text); border-color: var(--accent); }
  .rform { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: var(--fs-sm); color: var(--text-2); }
  input { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; outline: none; min-width: 0; }
  input:focus { border-color: var(--accent); }
  .rform input { flex: 1; min-width: 140px; }
  .rform input.n { flex: 0 0 52px; min-width: 0; text-align: center; }
  .hint { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); }
  .steps li { display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 10px; border-radius: var(--r-sm); background: var(--surface); }
  .st { flex: 1; min-width: 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
  .steps li.done .st { text-decoration: line-through; color: var(--text-muted); }
  .del { opacity: 0; }
  .steps li:hover .del, .del:focus-visible { opacity: 1; }
  .sform { display: flex; align-items: center; gap: 8px; padding: 0 10px; border-radius: var(--r-sm); border: 1px dashed var(--border); color: var(--text-muted); }
  .sform:focus-within { border-color: var(--accent); }
  .sform input { flex: 1; border: none; background: none; padding: 9px 0; }
  .aibox { margin-top: 8px; padding: 12px; border-radius: var(--r-md); border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border)); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .aibox h3 { margin: 0; }
  .tip { margin: 0; font-size: var(--fs-sm); color: var(--text-2); line-height: 1.5; }
  .ph { margin: 4px 0 0; font-size: var(--fs-2xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
  .pick { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); cursor: pointer; }
  .pick input { margin-top: 3px; accent-color: var(--accent); }
  .aiact { display: flex; gap: 6px; margin-top: 4px; }
</style>
