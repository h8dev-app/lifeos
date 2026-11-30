<script lang="ts">
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import StoryDialog from "./StoryDialog.svelte";
  import { guard, reloadTasks, say } from "../lib/app.svelte";
  import {
    addStory, deleteStory, listStories, setStoryEstimate, setStoryPriority, setStoryStatus, updateStory, type StoryInput,
  } from "../lib/db/stories";
  import { addTask } from "../lib/db/tasks";
  import {
    backlogTotals, blockers, recommendedOrder, STORY_PRIORITIES, STORY_STATUSES, storyPriority,
    type Story, type StoryPriority, type StoryStatus,
  } from "../lib/projects/backlog";
  import { ESTIMATES, formatHours, overloadedDays, schedule } from "../lib/projects/schedule";
  import type { ProjectModule } from "../lib/projects/modules";
  import type { Project } from "../lib/projects/projects";
  import { formatDay, today } from "../lib/dates";

  // Backlog page of a project: planning (stories on a timeline, length =
  // estimated time at the project's daily pace, stacking shown per day) and
  // a table to write and edit the stories.
  let { project, module, onmodule, onchange }: {
    project: Project;
    module: ProjectModule;
    /** Save the backlog settings (hours per day, week-ends). */
    onmodule: (patch: Partial<ProjectModule>) => void;
    onchange?: () => void;
  } = $props();

  let stories = $state<Story[]>([]);
  let tab = $state<"plan" | "table" | "done">("plan");
  let dialog = $state<{ story: Story | null } | null>(null);
  let newTitle = $state("");
  let newPriority = $state("2");
  let newEstimate = $state("");

  async function load() {
    stories = await listStories(project.id);
  }
  $effect(() => {
    void project.id;
    guard(load);
  });

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => {
      await action();
      await load();
      onchange?.();
    });
  };

  const hoursPerDay = $derived(module.hoursPerDay ?? 2);
  const weekends = $derived(module.weekends === true);
  const ordered = $derived(recommendedOrder(stories));
  const plan = $derived(schedule(ordered.order, { start: today(), hoursPerDay, weekends }));
  const totals = $derived(backlogTotals(stories));
  const overloaded = $derived(overloadedDays(plan));
  const done = $derived(stories.filter((s) => s.status === "done"));
  const rankOf = (id: string) => ordered.order.findIndex((s) => s.id === id) + 1;
  const plannedOf = (id: string) => plan.items.find((p) => p.story.id === id);
  const num = (id: string) => stories.find((s) => s.id === id)?.number;

  const PACE = [1, 2, 3, 4, 5, 6, 7, 8].map((h) => ({ value: String(h), label: `${h} h par jour` }));
  const ESTIMATE_OPTIONS = [{ value: "", label: "À estimer" }, ...ESTIMATES.map((e) => ({ value: String(e.hours), label: e.label }))];

  async function quickAdd(e: SubmitEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const input: StoryInput = {
      title, story: null, criteria: null, priority: Number(newPriority) as StoryPriority,
      estimateHours: newEstimate ? Number(newEstimate) : null, startDate: null, status: "todo", dependsOn: [],
    };
    newTitle = "";
    newEstimate = "";
    await run(() => addStory(project.id, input));
  }

  async function save(input: StoryInput) {
    const s = dialog?.story;
    dialog = null;
    await run(() => (s ? updateStory(s.id, input) : addStory(project.id, input)));
  }

  async function remove() {
    const s = dialog?.story;
    dialog = null;
    if (s) await run(() => deleteStory(s.id));
  }

  async function toTask() {
    const s = dialog?.story;
    if (!s) return;
    dialog = null;
    await guard(async () => {
      await addTask({ title: `#${s.number} ${s.title}`, projectId: project.id, priority: s.priority === 1 ? 1 : s.priority === 2 ? 2 : 3 });
      await reloadTasks();
      onchange?.();
      say(`Tâche « #${s.number} » ajoutée au projet.`, "ok");
    });
  }

  // ------------------------------------------------------------ timeline
  const DAY_W = 46;
  const t = today();
  const dayNum = (d: string) => Number(d.slice(8));
  const weekday = (d: string) => ["D", "L", "M", "M", "J", "V", "S"][new Date(`${d}T12:00:00`).getDay()];
  const isMonday = (d: string) => new Date(`${d}T12:00:00`).getDay() === 1;
  const monthOf = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { month: "short" });
  const loadColor = (n: number) => (n > 1.001 ? "var(--error)" : n > 0 ? "var(--ok)" : "transparent");
</script>

<div class="head">
  <div class="seg" role="tablist" aria-label="Vue">
    <button role="tab" aria-selected={tab === "plan"} class:on={tab === "plan"} onclick={() => (tab = "plan")}><Icon name="calendar-clock" size={14} /> Planning</button>
    <button role="tab" aria-selected={tab === "table"} class:on={tab === "table"} onclick={() => (tab = "table")}><Icon name="list-ordered" size={14} /> Tableau</button>
    <button role="tab" aria-selected={tab === "done"} class:on={tab === "done"} onclick={() => (tab = "done")}>Terminées{totals.done ? ` · ${totals.done}` : ""}</button>
  </div>
  <p class="summary">
    <strong>{totals.open}</strong> à faire · <strong>{formatHours(totals.hoursLeft)}</strong> de travail
    {#if plan.endDay && totals.open}· fin estimée <strong>{formatDay(plan.endDay)}</strong>{/if}
    {#if totals.unestimated}<span class="muted"> · {totals.unestimated} à estimer</span>{/if}
  </p>
  <span class="grow"></span>
  <div class="pace" title="Temps que tu donnes à ce projet chaque jour : il règle la durée des barres">
    <Select label="Rythme" value={String(hoursPerDay)} onchange={(v) => onmodule({ hoursPerDay: Number(v) })} options={PACE} />
    <label class="check"><input type="checkbox" checked={weekends} onchange={(e) => onmodule({ weekends: e.currentTarget.checked })} /> week-ends</label>
  </div>
  <button class="primary" onclick={() => (dialog = { story: null })}><Icon name="plus" size={14} /> Story</button>
</div>

{#if ordered.cyclic.length}
  <div class="warn"><Icon name="git-branch" size={14} /> Dépendances en boucle entre {ordered.cyclic.map((s) => `#${s.number}`).join(", ")} : ces stories ne peuvent pas être planifiées. Retire un des liens.</div>
{/if}

{#if tab === "plan"}
  {#if ordered.order.length === 0}
    <div class="empty">
      <Icon name="calendar-clock" size={26} />
      <p>Ajoute des user stories et estime leur temps : elles s'aligneront ici dans l'ordre où les faire, avec leur durée réelle à ton rythme ({hoursPerDay} h par jour).</p>
    </div>
  {:else}
    {#if overloaded.length}
      <div class="warn"><Icon name="alarm-clock" size={14} /> Plusieurs stories en même temps le{overloaded.length > 1 ? "s" : ""} {overloaded.map((d) => formatDay(d)).join(", ")} (date de début imposée).</div>
    {/if}
    <div class="timeline" style:--day-w="{DAY_W}px">
      <div class="labels">
        <div class="lh"></div>
        <div class="lmeter">Charge</div>
        {#each plan.items as p, i (p.story.id)}
          <button class="lrow" onclick={() => (dialog = { story: p.story })} title={p.story.title}>
            <span class="rank">{i + 1}</span>
            <span class="num">#{p.story.number}</span>
            <span class="lt">{p.story.title}</span>
          </button>
        {/each}
      </div>
      <div class="scroll">
        <div class="grid" style:width="{plan.days.length * DAY_W}px">
          <div class="days">
            {#each plan.days as d, i (d)}
              <div class="day" class:today={d === t} class:monday={isMonday(d) && i > 0}>
                <span class="mon">{i === 0 || dayNum(d) === 1 ? monthOf(d) : ""}</span>
                <span class="wd">{weekday(d)}</span><span class="dn">{dayNum(d)}</span>
              </div>
            {/each}
          </div>
          <div class="meter">
            {#each plan.load as n, i (i)}
              <span class="mcell" title="{formatDay(plan.days[i])} : {formatHours(n * hoursPerDay)} prévues pour {hoursPerDay} h">
                <span style:height="{Math.min(n, 2) * 50}%" style:background={loadColor(n)}></span>
              </span>
            {/each}
          </div>
          {#each plan.items as p (p.story.id)}
            {@const pr = storyPriority(p.story.priority)}
            {@const wait = blockers(p.story, stories)}
            <div class="row">
              {#each plan.days as d, i (d)}<span class="cell" class:monday={isMonday(d) && i > 0} class:today={d === t}></span>{/each}
              <button class="bar" class:guess={!p.estimated} class:doing={p.story.status === "doing"}
                style:left="{p.start * DAY_W + 2}px" style:width="{Math.max((p.end - p.start) * DAY_W - 4, 18)}px"
                style:--c={pr.color}
                title="#{p.story.number} · {p.estimated ? formatHours(p.story.estimateHours) : 'non estimée'} · {formatDay(p.startDay)} → {formatDay(p.endDay)}{wait.length ? ` · après ${wait.map((w) => `#${w.number}`).join(', ')}` : ''}"
                onclick={() => (dialog = { story: p.story })}>
                {#if wait.length}<Icon name="lock" size={11} />{/if}
                <span>{p.estimated ? formatHours(p.story.estimateHours) : "?"}</span>
              </button>
            </div>
          {/each}
        </div>
      </div>
    </div>
    <p class="legend">
      <span><i class="lg" style:background="var(--error)"></i>Must</span>
      <span><i class="lg" style:background="var(--warn)"></i>Should</span>
      <span><i class="lg" style:background="var(--accent)"></i>Could</span>
      <span><i class="lg guess"></i>non estimée (1 jour de projet par défaut)</span>
      <span><Icon name="lock" size={11} /> attend une autre story</span>
    </p>
  {/if}

{:else if tab === "table"}
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th class="c-rank" title="Ordre conseillé">Ordre</th><th>User story</th><th>Priorité</th><th>Temps</th><th>Dépend de</th><th>Prévue</th><th>Statut</th></tr>
      </thead>
      <tbody>
        {#each [...ordered.order, ...ordered.cyclic] as s (s.id)}
          {@const wait = blockers(s, stories)}
          {@const pl = plannedOf(s.id)}
          <tr>
            <td class="c-rank">{rankOf(s.id) || "–"}</td>
            <td class="c-story">
              <button class="story-btn" onclick={() => (dialog = { story: s })}>
                <span class="num">#{s.number}</span> {s.title}
              </button>
            </td>
            <td class="c-sel">
              <Select label="Priorité" value={String(s.priority)} onchange={(v) => run(() => setStoryPriority(s.id, Number(v) as StoryPriority))}
                options={STORY_PRIORITIES.map((p) => ({ value: String(p.id), label: p.short, color: p.color }))} />
            </td>
            <td class="c-sel">
              <Select label="Temps" value={s.estimateHours ? String(s.estimateHours) : ""}
                onchange={(v) => run(() => setStoryEstimate(s.id, v ? Number(v) : null))}
                options={s.estimateHours && !ESTIMATES.some((e) => e.hours === s.estimateHours)
                  ? [...ESTIMATE_OPTIONS, { value: String(s.estimateHours), label: formatHours(s.estimateHours) }] : ESTIMATE_OPTIONS} />
            </td>
            <td class="c-deps">
              {#each s.dependsOn as d (d)}
                <span class="dep" class:waiting={wait.some((w) => w.id === d)}>
                  {#if wait.some((w) => w.id === d)}<Icon name="lock" size={10} />{/if}#{num(d)}
                </span>
              {:else}<span class="muted">–</span>
              {/each}
            </td>
            <td class="c-when">{pl ? `${formatDay(pl.startDay)} → ${formatDay(pl.endDay)}` : "–"}</td>
            <td class="c-sel">
              <Select label="Statut" value={s.status} onchange={(v) => run(() => setStoryStatus(s.id, v as StoryStatus))}
                options={STORY_STATUSES.map((x) => ({ value: x.id, label: x.label }))} />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <form class="add" onsubmit={quickAdd}>
    <input bind:value={newTitle} placeholder="Nouvelle user story (ex. En tant que …, je veux …, afin de …)" aria-label="Nouvelle user story" />
    <Select label="Priorité" up bind:value={newPriority} options={STORY_PRIORITIES.map((p) => ({ value: String(p.id), label: p.short, color: p.color }))} />
    <Select label="Temps" up bind:value={newEstimate} options={ESTIMATE_OPTIONS} />
    <button type="submit" class="primary" disabled={!newTitle.trim()}><Icon name="plus" size={14} /> Ajouter</button>
  </form>
  <p class="muted small">L'ordre tient compte des dépendances (une story passe après celles qu'elle attend), puis de la priorité. Clique une story pour son récit, ses critères et ses dépendances.</p>

{:else}
  {#if done.length === 0}<p class="muted">Aucune story terminée.</p>{/if}
  <ul class="done-list">
    {#each done as s (s.id)}
      <li>
        <input type="checkbox" checked onchange={() => run(() => setStoryStatus(s.id, "todo"))} aria-label="Rouvrir #{s.number}" />
        <button class="story-btn" onclick={() => (dialog = { story: s })}><span class="num">#{s.number}</span> {s.title}</button>
        <span class="muted small">{formatHours(s.estimateHours)}</span>
      </li>
    {/each}
  </ul>
{/if}

{#if dialog}
  <StoryDialog story={dialog.story} all={stories} onsave={save}
    ondelete={dialog.story ? remove : undefined} ontask={dialog.story ? toTask : undefined}
    oncancel={() => (dialog = null)} />
{/if}

<style>
  .head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  .summary { margin: 0; font-size: 13px; color: var(--text-muted); }
  .summary strong { color: var(--text); font-weight: 600; }
  button { font: inherit; cursor: pointer; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 9px; overflow: hidden; }
  .seg button {
    display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent;
    color: var(--text-muted); padding: 6px 12px; font-size: 13px;
  }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .pace { display: flex; align-items: center; gap: 10px; }
  .check { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-muted); cursor: pointer; }
  .check input { accent-color: var(--accent); }
  .primary {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px; border: none;
    background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 13px;
  }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .warn {
    display: flex; align-items: center; gap: 8px; padding: 8px 12px; margin-bottom: 10px; border-radius: 8px;
    color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); font-size: 13px;
  }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 40px; color: var(--text-muted); text-align: center; }
  .empty p { max-width: 520px; }

  /* timeline */
  .timeline { display: flex; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
  .labels { flex: 0 0 280px; width: 280px; min-width: 0; overflow: hidden; border-right: 1px solid var(--border); background: var(--panel-bg); z-index: 1; }
  .lh { height: 50px; border-bottom: 1px solid var(--border); }
  .lmeter, .meter { height: 30px; }
  .lmeter { display: flex; align-items: center; padding: 0 12px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid var(--border); }
  .lrow {
    display: flex; align-items: center; gap: 8px; width: 100%; height: 38px; padding: 0 10px; text-align: left;
    background: none; border: none; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); color: var(--text);
  }
  .lrow:hover .lt { color: var(--accent); }
  .rank {
    display: grid; place-items: center; min-width: 20px; height: 20px; border-radius: 6px; flex-shrink: 0;
    background: var(--accent-soft); color: var(--accent); font: 11px var(--mono);
  }
  .num { font: 11px var(--mono); color: var(--text-muted); flex-shrink: 0; }
  .lt { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
  .scroll { flex: 1; overflow-x: auto; overflow-y: hidden; }
  .grid { position: relative; }
  .days { display: flex; height: 50px; border-bottom: 1px solid var(--border); }
  .day {
    position: relative; flex: 0 0 var(--day-w); display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
    padding: 4px 0; font-size: 11px; color: var(--text-muted);
  }
  .day .mon { height: 12px; font-size: 10px; text-transform: capitalize; color: var(--text); white-space: nowrap; }
  .day .dn { font: 12px var(--mono); color: var(--text); }
  .day.today .dn { color: var(--accent); font-weight: 700; }
  .monday { box-shadow: inset 1px 0 0 var(--border); }
  .meter { display: flex; border-bottom: 1px solid var(--border); }
  .mcell { flex: 0 0 var(--day-w); display: flex; align-items: flex-end; justify-content: center; padding: 4px 8px; }
  .mcell span { display: block; width: 100%; border-radius: 3px 3px 0 0; transition: height 300ms var(--ease); }
  .row { position: relative; display: flex; height: 38px; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); }
  .cell { flex: 0 0 var(--day-w); }
  .cell.today { background: var(--accent-faint); }
  .bar {
    position: absolute; top: 7px; height: 24px; display: flex; align-items: center; gap: 4px; padding: 0 8px;
    border-radius: 7px; border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
    background: color-mix(in srgb, var(--c) 30%, var(--panel));
    color: var(--text); font: 11px var(--mono); white-space: nowrap; overflow: hidden;
  }
  .bar:hover { background: color-mix(in srgb, var(--c) 45%, var(--panel)); }
  .bar.guess { border-style: dashed; background: repeating-linear-gradient(45deg, var(--surface), var(--surface) 5px, transparent 5px, transparent 10px); }
  .bar.doing { box-shadow: 0 0 0 2px var(--accent); }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin: 10px 2px 0; font-size: 12px; color: var(--text-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .lg { display: inline-block; width: 14px; height: 8px; border-radius: 3px; }
  .lg.guess { border: 1px dashed var(--text-muted); }

  /* table */
  .table-wrap { border: 1px solid var(--border); border-radius: 12px; overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; font-weight: 600; font-size: 12px; color: var(--text-muted); padding: 9px 10px; border-bottom: 1px solid var(--border); background: var(--surface); white-space: nowrap; }
  td { padding: 6px 10px; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); vertical-align: middle; }
  tr:last-child td { border-bottom: none; }
  .c-rank { width: 52px; text-align: center; font: 12px var(--mono); color: var(--accent); }
  .c-story { min-width: 280px; }
  .story-btn { background: none; border: none; padding: 0; color: var(--text); text-align: left; line-height: 1.4; }
  .story-btn:hover { color: var(--accent); }
  .c-sel { width: 1%; white-space: nowrap; }
  .c-sel :global(.trigger) { padding: 4px 8px; font-size: 12px; }
  .c-deps { white-space: nowrap; }
  .dep { display: inline-flex; align-items: center; gap: 3px; margin-right: 4px; padding: 1px 6px; border-radius: 999px; background: var(--surface-strong); font: 11px var(--mono); color: var(--text-muted); }
  .dep.waiting { color: var(--warn); }
  .c-when { white-space: nowrap; color: var(--text-muted); font-size: 12px; }
  .add { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .add input {
    flex: 1; min-width: 0; background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 8px 11px; color: var(--text); font: inherit; font-size: 13px; outline: none;
  }
  .add input:focus { border-color: var(--accent); }
  .done-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .done-list li { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 8px; background: var(--surface); }
  .done-list input { accent-color: var(--accent); }
  .done-list .story-btn { flex: 1; color: var(--text-muted); text-decoration: line-through; }
</style>
