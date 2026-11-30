<script lang="ts">
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import StoryDialog from "./StoryDialog.svelte";
  import { guard, reloadTasks, say } from "../lib/app.svelte";
  import {
    addStory, deleteStories, deleteStory, listStories, setStoriesCategory, setStoriesEstimate, setStoriesPriority,
    setStoriesStatus, setStoryEstimate, setStoryPriority, setStoryStatus, updateStory, type StoryInput,
  } from "../lib/db/stories";
  import { addTask } from "../lib/db/tasks";
  import {
    backlogTotals, blockers, categoryColor, recommendedOrder, STORY_PRIORITIES, STORY_STATUSES, storyCategories, storyPriority,
    suffixCategories, type Story, type StoryPriority, type StoryStatus,
  } from "../lib/projects/backlog";
  import { ESTIMATES, formatHours, overloadedDays, schedule } from "../lib/projects/schedule";
  import type { ProjectModule } from "../lib/projects/modules";
  import type { Project } from "../lib/projects/projects";
  import { formatDay, today } from "../lib/dates";

  // Backlog page of a project: a table to write, sort into categories and
  // edit the stories (several at once), and a planning (stories on a
  // timeline, length = estimated time at the project's daily pace, stacking
  // shown per day).
  let { project, module, onmodule, onchange }: {
    project: Project;
    module: ProjectModule;
    /** Save the backlog settings (hours per day, week-ends). */
    onmodule: (patch: Partial<ProjectModule>) => void;
    onchange?: () => void;
  } = $props();

  let stories = $state<Story[]>([]);
  let tab = $state<"plan" | "table" | "done">("table");
  let dialog = $state<{ story: Story | null } | null>(null);
  let newTitle = $state("");
  let newPriority = $state("2");
  let newEstimate = $state("");

  async function load() {
    stories = await listStories(project.id);
    // Forget selected stories that no longer exist.
    selected = new Set([...selected].filter((id) => stories.some((s) => s.id === id)));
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

  // ------------------------------------------------------------ categories (filter)
  const ALL = "__all__";
  const NONE = "__none__";
  let filter = $state(ALL);
  const categories = $derived(storyCategories(stories));
  const suggestions = $derived(suffixCategories(stories));
  const inFilter = (s: Story) =>
    filter === ALL ? true : filter === NONE ? !s.category : s.category?.toLowerCase() === filter.toLowerCase();
  const countIn = (c: string | null) =>
    stories.filter((s) => s.status !== "done" && (c === null ? !s.category : s.category?.toLowerCase() === c.toLowerCase())).length;
  const color = (c: string | null) => categoryColor(c, categories);

  /** "Soudure - Dev" → category Dev, for every story found (titles unchanged). */
  async function applySuggestions() {
    const list = suggestions;
    await run(async () => { for (const s of list) await setStoriesCategory(s.ids, s.category); });
    say(`${list.reduce((n, s) => n + s.ids.length, 0)} stories classées (${list.map((s) => s.category).join(", ")}).`, "ok");
  }

  // ------------------------------------------------------------ planning
  const hoursPerDay = $derived(module.hoursPerDay ?? 2);
  const weekends = $derived(module.weekends === true);
  const ordered = $derived(recommendedOrder(stories));
  const plan = $derived(schedule(ordered.order, { start: today(), hoursPerDay, weekends }));
  const totals = $derived(backlogTotals(stories));
  const overloaded = $derived(overloadedDays(plan));
  const done = $derived(stories.filter((s) => s.status === "done" && inFilter(s)));
  const rankOf = (id: string) => ordered.order.findIndex((s) => s.id === id) + 1;
  const plannedOf = (id: string) => plan.items.find((p) => p.story.id === id);
  const num = (id: string) => stories.find((s) => s.id === id)?.number;
  const rows = $derived([...ordered.order, ...ordered.cyclic].filter(inFilter));
  const planRows = $derived(plan.items.filter((p) => inFilter(p.story)));

  const PACE = [1, 2, 3, 4, 5, 6, 7, 8].map((h) => ({ value: String(h), label: `${h} h par jour` }));
  const ESTIMATE_OPTIONS = [{ value: "", label: "À estimer" }, ...ESTIMATES.map((e) => ({ value: String(e.hours), label: e.label }))];
  const PRIORITY_OPTIONS = STORY_PRIORITIES.map((p) => ({ value: String(p.id), label: p.short, color: p.color }));

  // ------------------------------------------------------------ selection
  let selected = $state<Set<string>>(new Set());
  let newCat = $state("");
  let confirmDelete = $state(false);
  const selecting = $derived(selected.size > 0);
  const allShownSelected = $derived(rows.length > 0 && rows.every((s) => selected.has(s.id)));

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    selected = next;
    confirmDelete = false;
  }
  function toggleAll() {
    selected = allShownSelected ? new Set() : new Set(rows.map((s) => s.id));
    confirmDelete = false;
  }
  async function bulk(action: (ids: string[]) => Promise<unknown>, message: string) {
    const list = [...selected];
    await run(() => action(list));
    say(`${list.length} stor${list.length > 1 ? "ies" : "y"} : ${message}.`, "ok");
  }
  async function bulkCategory(v: string) {
    await bulk((l) => setStoriesCategory(l, v || null), v ? `catégorie ${v}` : "sans catégorie");
  }
  async function bulkNewCategory(e: SubmitEvent) {
    e.preventDefault();
    const c = newCat.trim();
    if (!c) return;
    newCat = "";
    await bulk((l) => setStoriesCategory(l, c), `catégorie ${c}`);
  }
  async function bulkDelete() {
    if (!confirmDelete) { confirmDelete = true; return; }
    confirmDelete = false;
    const list = [...selected];
    selected = new Set();
    await run(() => deleteStories(list));
    say(`${list.length} stor${list.length > 1 ? "ies" : "y"} supprimée${list.length > 1 ? "s" : ""}.`);
  }

  // ------------------------------------------------------------ create / edit
  async function quickAdd(e: SubmitEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const input: StoryInput = {
      title, story: null, criteria: null, priority: Number(newPriority) as StoryPriority,
      estimateHours: newEstimate ? Number(newEstimate) : null, startDate: null, status: "todo", dependsOn: [],
      category: filter !== ALL && filter !== NONE ? filter : null,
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
  const ZOOMS = [44, 72, 110];
  let zoom = $state(1);
  const dayW = $derived(ZOOMS[zoom]);
  const t = today();
  const dayNum = (d: string) => Number(d.slice(8));
  const weekday = (d: string) => ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."][new Date(`${d}T12:00:00`).getDay()];
  const isMonday = (d: string) => new Date(`${d}T12:00:00`).getDay() === 1;
  const monthOf = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { month: "long" });
  const loadColor = (n: number) => (n > 1.001 ? "var(--error)" : n > 0 ? "var(--ok)" : "transparent");
</script>

<!-- ------------------------------------------------------------ header -->
<div class="head">
  <div class="seg" role="tablist" aria-label="Vue">
    <button role="tab" aria-selected={tab === "table"} class:on={tab === "table"} onclick={() => (tab = "table")}><Icon name="list-ordered" size={14} /> Tableau</button>
    <button role="tab" aria-selected={tab === "plan"} class:on={tab === "plan"} onclick={() => (tab = "plan")}><Icon name="calendar-clock" size={14} /> Planning</button>
    <button role="tab" aria-selected={tab === "done"} class:on={tab === "done"} onclick={() => (tab = "done")}>Terminées{totals.done ? ` · ${totals.done}` : ""}</button>
  </div>
  <p class="summary">
    <strong>{totals.open}</strong> à faire · <strong>{formatHours(totals.hoursLeft)}</strong> de travail
    {#if plan.endDay && totals.open}· fin estimée <strong>{formatDay(plan.endDay)}</strong>{/if}
    {#if totals.unestimated}<span class="muted"> · {totals.unestimated} à estimer</span>{/if}
  </p>
  <span class="grow"></span>
  <div class="pace" title="Temps que tu donnes à ce projet chaque jour : il règle la durée des barres du planning">
    <Select label="Rythme" value={String(hoursPerDay)} onchange={(v) => onmodule({ hoursPerDay: Number(v) })} options={PACE} />
    <label class="check"><input type="checkbox" checked={weekends} onchange={(e) => onmodule({ weekends: e.currentTarget.checked })} /> week-ends</label>
  </div>
  <button class="primary" onclick={() => (dialog = { story: null })}><Icon name="plus" size={14} /> Story</button>
</div>

<!-- Category filter (also used by the planning). -->
{#if categories.length}
  <div class="cats">
    <button class="chip" class:on={filter === ALL} onclick={() => (filter = ALL)}>Toutes <span>{totals.open}</span></button>
    {#each categories as c (c)}
      <button class="chip" class:on={filter.toLowerCase() === c.toLowerCase()} onclick={() => (filter = c)}>
        <i style:background={color(c)}></i>{c} <span>{countIn(c)}</span>
      </button>
    {/each}
    <button class="chip" class:on={filter === NONE} onclick={() => (filter = NONE)}>Sans catégorie <span>{countIn(null)}</span></button>
  </div>
{/if}
{#if suggestions.length}
  <div class="suggest">
    <Icon name="sparkles" size={14} />
    <span>Tes titres finissent par une catégorie : {suggestions.map((s) => `« ${s.category} » (${s.ids.length})`).join(", ")}. Les classer ? Les titres ne changent pas.</span>
    <button onclick={applySuggestions}>Classer</button>
  </div>
{/if}
{#if ordered.cyclic.length}
  <div class="warn"><Icon name="git-branch" size={14} /> Dépendances en boucle entre {ordered.cyclic.map((s) => `#${s.number}`).join(", ")} : ces stories ne peuvent pas être planifiées. Retire un des liens.</div>
{/if}

{#if tab === "table"}
  <!-- ------------------------------------------------------------ table -->
  {#if selecting}
    <div class="selbar anim-drop" role="toolbar" aria-label="Actions sur la sélection">
      <strong>{selected.size} sélectionnée{selected.size > 1 ? "s" : ""}</strong>
      {#if categories.length}
        <Select label="Catégorie" mode="action" placeholder="Catégorie…" onchange={bulkCategory} options={[
          ...categories.map((c) => ({ value: c, label: c })),
          { value: "", label: "Sans catégorie" },
        ]} />
      {/if}
      <form class="newcat" onsubmit={bulkNewCategory}>
        <input bind:value={newCat} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie pour la sélection" />
        <button type="submit" disabled={!newCat.trim()}>OK</button>
      </form>
      <Select label="Priorité" mode="action" placeholder="Priorité…" options={PRIORITY_OPTIONS}
        onchange={(v) => bulk((l) => setStoriesPriority(l, Number(v) as StoryPriority), `priorité ${storyPriority(Number(v)).short}`)} />
      <Select label="Temps" mode="action" placeholder="Temps…" options={ESTIMATE_OPTIONS}
        onchange={(v) => bulk((l) => setStoriesEstimate(l, v ? Number(v) : null), v ? formatHours(Number(v)) : "à estimer")} />
      <Select label="Statut" mode="action" placeholder="Statut…" options={STORY_STATUSES.map((x) => ({ value: x.id, label: x.label }))}
        onchange={(v) => bulk((l) => setStoriesStatus(l, v as StoryStatus), STORY_STATUSES.find((x) => x.id === v)!.label.toLowerCase())} />
      <button class="danger" onclick={bulkDelete}>{#if confirmDelete}Confirmer la suppression{:else}<Icon name="trash-2" size={14} /> Supprimer{/if}</button>
      <span class="grow"></span>
      <button class="ghost" onclick={() => { selected = new Set(); confirmDelete = false; }}>Désélectionner</button>
    </div>
  {/if}

  <div class="table-wrap">
    <table>
      <colgroup>
        <col class="w-check" /><col class="w-rank" /><col class="w-cat" /><col class="w-story" /><col class="w-sel" />
        <col class="w-sel" /><col class="w-deps" /><col class="w-when" /><col class="w-sel" />
      </colgroup>
      <thead>
        <tr>
          <th class="c-check"><input type="checkbox" checked={allShownSelected} onchange={toggleAll} aria-label="Tout sélectionner" /></th>
          <th class="c-rank" title="Ordre conseillé : dépendances d'abord, puis priorité">Ordre</th>
          <th>Catégorie</th>
          <th>User story</th>
          <th>Priorité</th>
          <th>Temps</th>
          <th>Dépend de</th>
          <th>Prévue</th>
          <th>Statut</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as s (s.id)}
          {@const wait = blockers(s, stories)}
          {@const pl = plannedOf(s.id)}
          <tr class:sel={selected.has(s.id)}>
            <td class="c-check"><input type="checkbox" checked={selected.has(s.id)} onchange={() => toggle(s.id)} aria-label="Sélectionner #{s.number}" /></td>
            <td class="c-rank">{rankOf(s.id) || "–"}</td>
            <td>{#if s.category}<span class="cat"><i style:background={color(s.category)}></i>{s.category}</span>{:else}<span class="muted">–</span>{/if}</td>
            <td class="c-story">
              <button class="story-btn" onclick={() => (dialog = { story: s })}>
                <span class="num">#{s.number}</span>
                <span class="st">{s.title}</span>
              </button>
              {#if s.story}<span class="narr">{s.story}</span>{/if}
            </td>
            <td>
              <Select label="Priorité" value={String(s.priority)} options={PRIORITY_OPTIONS}
                onchange={(v) => run(() => setStoryPriority(s.id, Number(v) as StoryPriority))} />
            </td>
            <td>
              <Select label="Temps" value={s.estimateHours ? String(s.estimateHours) : ""}
                onchange={(v) => run(() => setStoryEstimate(s.id, v ? Number(v) : null))}
                options={s.estimateHours && !ESTIMATES.some((e) => e.hours === s.estimateHours)
                  ? [...ESTIMATE_OPTIONS, { value: String(s.estimateHours), label: formatHours(s.estimateHours) }] : ESTIMATE_OPTIONS} />
            </td>
            <td>
              {#each s.dependsOn as d (d)}
                <span class="dep" class:waiting={wait.some((w) => w.id === d)} title={stories.find((x) => x.id === d)?.title}>
                  {#if wait.some((w) => w.id === d)}<Icon name="lock" size={11} />{/if}#{num(d)}
                </span>
              {:else}<span class="muted">–</span>
              {/each}
            </td>
            <td class="c-when">{#if pl}{formatDay(pl.startDay)}<br /><span class="muted">→ {formatDay(pl.endDay)}</span>{:else}–{/if}</td>
            <td>
              <Select label="Statut" value={s.status} onchange={(v) => run(() => setStoryStatus(s.id, v as StoryStatus))}
                options={STORY_STATUSES.map((x) => ({ value: x.id, label: x.label }))} />
            </td>
          </tr>
        {:else}
          <tr><td colspan="9" class="empty-row">Aucune story {filter === ALL ? "à faire" : "dans cette catégorie"}.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <form class="add" onsubmit={quickAdd}>
    <input bind:value={newTitle} placeholder="Nouvelle user story (ex. En tant que …, je veux …, afin de …)" aria-label="Nouvelle user story" />
    <Select label="Priorité" up bind:value={newPriority} options={PRIORITY_OPTIONS} />
    <Select label="Temps" up bind:value={newEstimate} options={ESTIMATE_OPTIONS} />
    <button type="submit" class="primary" disabled={!newTitle.trim()}><Icon name="plus" size={14} /> Ajouter</button>
  </form>

{:else if tab === "plan"}
  <!-- ------------------------------------------------------------ planning -->
  {#if planRows.length === 0}
    <div class="empty">
      <Icon name="calendar-clock" size={26} />
      <p>Ajoute des user stories et estime leur temps : elles s'aligneront ici dans l'ordre où les faire, avec leur durée réelle à ton rythme ({hoursPerDay} h par jour).</p>
    </div>
  {:else}
    {#if overloaded.length}
      <div class="warn"><Icon name="alarm-clock" size={14} /> Trop de travail prévu le{overloaded.length > 1 ? "s" : ""} {overloaded.map((d) => formatDay(d)).join(", ")} : des stories s'empilent (date de début imposée).</div>
    {/if}
    <div class="zoom">
      <span class="muted small">Zoom</span>
      <button onclick={() => (zoom = Math.max(0, zoom - 1))} disabled={zoom === 0} aria-label="Dézoomer">−</button>
      <button onclick={() => (zoom = Math.min(ZOOMS.length - 1, zoom + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Zoomer">+</button>
    </div>
    <div class="timeline" style:--day-w="{dayW}px">
      <div class="labels">
        <div class="lh"></div>
        <div class="lmeter">Charge du jour</div>
        {#each planRows as p (p.story.id)}
          <button class="lrow" onclick={() => (dialog = { story: p.story })} title={p.story.title}>
            <span class="rank">{rankOf(p.story.id)}</span>
            {#if p.story.category}<i class="dot" style:background={color(p.story.category)} title={p.story.category}></i>{/if}
            <span class="lt">{p.story.title}</span>
          </button>
        {/each}
      </div>
      <div class="scroll">
        <div class="grid" style:width="{plan.days.length * dayW}px">
          <div class="days">
            {#each plan.days as d, i (d)}
              <div class="day" class:today={d === t} class:monday={isMonday(d) && i > 0}>
                <span class="mon">{i === 0 || dayNum(d) === 1 ? monthOf(d) : ""}</span>
                <span class="wd">{dayW >= 70 ? weekday(d) : weekday(d)[0].toUpperCase()}</span><span class="dn">{dayNum(d)}</span>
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
          {#each planRows as p (p.story.id)}
            {@const pr = storyPriority(p.story.priority)}
            {@const wait = blockers(p.story, stories)}
            <div class="row">
              {#each plan.days as d, i (d)}<span class="cell" class:monday={isMonday(d) && i > 0} class:today={d === t}></span>{/each}
              <button class="bar" class:guess={!p.estimated} class:doing={p.story.status === "doing"}
                style:left="{p.start * dayW + 3}px" style:width="{Math.max((p.end - p.start) * dayW - 6, 22)}px"
                style:--c={pr.color}
                title="#{p.story.number} {p.story.title} · {p.estimated ? formatHours(p.story.estimateHours) : 'non estimée'} · {formatDay(p.startDay)} → {formatDay(p.endDay)}{wait.length ? ` · après ${wait.map((w) => `#${w.number}`).join(', ')}` : ''}"
                onclick={() => (dialog = { story: p.story })}>
                {#if wait.length}<Icon name="lock" size={12} />{/if}
                <span class="bt">{p.estimated ? formatHours(p.story.estimateHours) : "?"}{dayW >= 70 && (p.end - p.start) * dayW > 140 ? ` · ${p.story.title}` : ""}</span>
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
      <span><i class="lg" style:background="var(--error)" style:height="12px" style:width="6px"></i>jour trop chargé</span>
    </p>
  {/if}

{:else}
  {#if done.length === 0}<p class="muted">Aucune story terminée.</p>{/if}
  <ul class="done-list">
    {#each done as s (s.id)}
      <li>
        <input type="checkbox" checked onchange={() => run(() => setStoryStatus(s.id, "todo"))} aria-label="Rouvrir #{s.number}" />
        {#if s.category}<span class="cat"><i style:background={color(s.category)}></i>{s.category}</span>{/if}
        <button class="story-btn" onclick={() => (dialog = { story: s })}><span class="num">#{s.number}</span> <span class="st">{s.title}</span></button>
        <span class="muted small">{formatHours(s.estimateHours)}</span>
      </li>
    {/each}
  </ul>
{/if}

{#if dialog}
  <StoryDialog story={dialog.story} all={stories} defaultCategory={filter !== ALL && filter !== NONE ? filter : null} onsave={save}
    ondelete={dialog.story ? remove : undefined} ontask={dialog.story ? toTask : undefined}
    oncancel={() => (dialog = null)} />
{/if}

<style>
  .head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  .summary { margin: 0; font-size: 14px; color: var(--text-muted); }
  .summary strong { color: var(--text); font-weight: 600; }
  button { font: inherit; cursor: pointer; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 9px; overflow: hidden; }
  .seg button {
    display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent;
    color: var(--text-muted); padding: 7px 14px; font-size: 14px;
  }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .pace { display: flex; align-items: center; gap: 10px; }
  .check { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-muted); cursor: pointer; }
  input[type="checkbox"] { accent-color: var(--accent); width: 16px; height: 16px; cursor: pointer; }
  .primary {
    display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 8px; border: none;
    background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 14px;
  }
  .primary:disabled { opacity: 0.4; cursor: default; }
  .warn, .suggest {
    display: flex; align-items: center; gap: 10px; padding: 9px 12px; margin-bottom: 12px; border-radius: 9px; font-size: 13px;
  }
  .warn { color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); }
  .suggest { color: var(--text); background: var(--accent-faint); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); }
  .suggest :global(svg) { color: var(--accent); flex-shrink: 0; }
  .suggest span { flex: 1; }
  .suggest button { padding: 5px 14px; border-radius: 8px; border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 40px; color: var(--text-muted); text-align: center; }
  .empty p { max-width: 520px; }

  /* categories */
  .cats { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .chip {
    display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text-muted);
  }
  .chip span { font: 11px var(--mono); opacity: 0.8; }
  .chip.on { color: var(--text); border-color: var(--accent); background: var(--accent-faint); }
  .chip i, .cat i, .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
  .cat { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; white-space: nowrap; }

  /* selection */
  .selbar {
    position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    padding: 9px 12px; margin-bottom: 10px; border-radius: 10px;
    background: var(--popup); border: 1px solid var(--accent); box-shadow: var(--shadow);
  }
  .selbar strong { margin-right: 4px; }
  .newcat { display: flex; gap: 4px; }
  .newcat input {
    width: 150px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 6px 9px;
    color: var(--text); font: inherit; font-size: 13px; outline: none;
  }
  .newcat input:focus { border-color: var(--accent); }
  .selbar button {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 8px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
  }
  .selbar button:disabled { opacity: 0.4; cursor: default; }
  .selbar .danger { color: var(--error); border-color: color-mix(in srgb, var(--error) 50%, var(--border)); }
  .selbar .ghost { background: none; border-color: transparent; color: var(--text-muted); }

  /* table: roomy, scrolls sideways when narrow */
  .table-wrap { border: 1px solid var(--border); border-radius: 12px; overflow-x: auto; }
  table { width: 100%; min-width: 1500px; border-collapse: collapse; font-size: 14px; table-layout: fixed; }
  .w-check { width: 48px; } .w-rank { width: 70px; } .w-cat { width: 150px; } .w-story { width: auto; }
  .w-sel { width: 175px; } .w-deps { width: 140px; } .w-when { width: 130px; }
  th {
    text-align: left; font-weight: 600; font-size: 12px; color: var(--text-muted);
    padding: 12px 14px; border-bottom: 1px solid var(--border); background: var(--popup); white-space: nowrap;
  }
  td { padding: 12px 14px; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); vertical-align: middle; }
  tr:last-child td { border-bottom: none; }
  tbody tr:hover td { background: var(--accent-faint); }
  tr.sel td { background: var(--accent-soft); }
  .c-check { text-align: center; }
  .c-rank { text-align: center; font: 13px var(--mono); color: var(--accent); }
  .story-btn { display: flex; align-items: baseline; gap: 8px; background: none; border: none; padding: 0; color: var(--text); text-align: left; line-height: 1.45; }
  .story-btn:hover .st { color: var(--accent); }
  .num { font: 12px var(--mono); color: var(--text-muted); flex-shrink: 0; }
  .st { font-weight: 500; }
  .narr { display: block; margin: 4px 0 0 34px; font-size: 12px; color: var(--text-muted); line-height: 1.4; }
  td :global(.select) { display: flex; }
  td :global(.trigger) { width: 100%; padding: 6px 10px; font-size: 13px; }
  .dep { display: inline-flex; align-items: center; gap: 3px; margin: 2px 4px 2px 0; padding: 2px 8px; border-radius: 999px; background: var(--surface-strong); font: 12px var(--mono); color: var(--text-muted); }
  .dep.waiting { color: var(--warn); }
  .c-when { font-size: 13px; line-height: 1.45; }
  .empty-row { text-align: center; color: var(--text-muted); padding: 28px; }
  .add { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
  .add input {
    flex: 1; min-width: 0; background: var(--surface); border: 1px solid var(--border); border-radius: 9px;
    padding: 10px 12px; color: var(--text); font: inherit; font-size: 14px; outline: none;
  }
  .add input:focus { border-color: var(--accent); }

  /* timeline */
  .zoom { display: flex; align-items: center; justify-content: flex-end; gap: 6px; margin-bottom: 8px; }
  .zoom button {
    display: grid; place-items: center; width: 28px; height: 26px; padding: 0; border-radius: 7px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text); font-size: 16px;
  }
  .zoom button:disabled { opacity: 0.35; cursor: default; }
  .timeline { display: flex; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
  .labels { flex: 0 0 320px; width: 320px; min-width: 0; overflow: hidden; border-right: 1px solid var(--border); background: var(--panel-bg); z-index: 1; }
  .lh { height: 58px; border-bottom: 1px solid var(--border); }
  .lmeter, .meter { height: 34px; }
  .lmeter { display: flex; align-items: center; padding: 0 14px; font-size: 12px; color: var(--text-muted); border-bottom: 1px solid var(--border); }
  .lrow {
    display: flex; align-items: center; gap: 9px; width: 100%; height: 48px; padding: 0 12px; text-align: left;
    background: none; border: none; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); color: var(--text);
  }
  .lrow:hover .lt { color: var(--accent); }
  .rank {
    display: grid; place-items: center; min-width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0;
    background: var(--accent-soft); color: var(--accent); font: 12px var(--mono);
  }
  .lt { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
  .scroll { flex: 1; overflow-x: auto; overflow-y: hidden; }
  .grid { position: relative; }
  .days { display: flex; height: 58px; border-bottom: 1px solid var(--border); }
  .day {
    flex: 0 0 var(--day-w); display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
    padding: 5px 0; font-size: 12px; color: var(--text-muted);
  }
  .day .mon { height: 14px; font-size: 11px; color: var(--text); white-space: nowrap; }
  .day .dn { font: 13px var(--mono); color: var(--text); }
  .day.today .dn { color: var(--accent); font-weight: 700; }
  .monday { box-shadow: inset 1px 0 0 var(--border); }
  .meter { display: flex; border-bottom: 1px solid var(--border); }
  .mcell { flex: 0 0 var(--day-w); display: flex; align-items: flex-end; justify-content: center; padding: 5px 10px; }
  .mcell span { display: block; width: 100%; border-radius: 3px 3px 0 0; transition: height 300ms var(--ease); }
  .row { position: relative; display: flex; height: 48px; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); }
  .cell { flex: 0 0 var(--day-w); }
  .cell.today { background: var(--accent-faint); }
  .bar {
    position: absolute; top: 9px; height: 30px; display: flex; align-items: center; gap: 5px; padding: 0 10px;
    border-radius: 8px; border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
    background: color-mix(in srgb, var(--c) 30%, var(--panel));
    color: var(--text); font-size: 12px; white-space: nowrap; overflow: hidden;
  }
  .bar .bt { overflow: hidden; text-overflow: ellipsis; }
  .bar:hover { background: color-mix(in srgb, var(--c) 45%, var(--panel)); }
  .bar.guess { border-style: dashed; background: repeating-linear-gradient(45deg, var(--surface), var(--surface) 5px, transparent 5px, transparent 10px); }
  .bar.doing { box-shadow: 0 0 0 2px var(--accent); }
  .legend { display: flex; flex-wrap: wrap; gap: 16px; margin: 12px 2px 0; font-size: 12px; color: var(--text-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .lg { display: inline-block; width: 14px; height: 8px; border-radius: 3px; }
  .lg.guess { border: 1px dashed var(--text-muted); }

  .done-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .done-list li { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 9px; background: var(--surface); }
  .done-list .story-btn { flex: 1; color: var(--text-muted); text-decoration: line-through; }
</style>
