<script lang="ts">
  import Icon from "./Icon.svelte";
  import StoryDialog from "./StoryDialog.svelte";
  import Select from "./Select.svelte";
  import { guard, reloadTasks, say } from "../lib/app.svelte";
  import {
    addStory, deleteStory, listStories, setStoryStatus, swapStoryPositions, updateStory, type StoryInput,
  } from "../lib/db/stories";
  import { addTask } from "../lib/db/tasks";
  import {
    backlogTotals, blockers, recommendedOrder, STORY_PRIORITIES, storyPriority, type Story, type StoryPriority,
  } from "../lib/projects/backlog";
  import type { Project } from "../lib/projects/projects";

  // Backlog of user stories for one project: recommended order (dependencies
  // first, then priority), view by priority with manual rank, done stories.
  let { project, onchange }: { project: Project; onchange?: () => void } = $props();

  let stories = $state<Story[]>([]);
  let view = $state<"order" | "priority" | "done">("order");
  let dialog = $state<{ story: Story | null } | null>(null);
  let newTitle = $state("");
  let newPriority = $state<StoryPriority>(2);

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

  const ordered = $derived(recommendedOrder(stories));
  const totals = $derived(backlogTotals(stories));
  const done = $derived(stories.filter((s) => s.status === "done"));
  const num = (id: string) => stories.find((s) => s.id === id)?.number;

  async function quickAdd(e: SubmitEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    newTitle = "";
    await run(() => addStory(project.id, { title, story: null, criteria: null, priority: newPriority, points: null, status: "todo", dependsOn: [] }));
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
      say(`Tâche « #${s.number} ${s.title} » ajoutée au projet.`, "ok");
    });
  }

  /** Manual rank inside a priority group (arrows of the "Par priorité" view). */
  async function move(s: Story, dir: -1 | 1) {
    const group = stories.filter((x) => x.status !== "done" && x.priority === s.priority)
      .sort((a, b) => a.position - b.position || a.number - b.number);
    const other = group[group.indexOf(s) + dir];
    if (other) await run(() => swapStoryPositions(s, other));
  }

  const toggleDone = (s: Story, on: boolean) => run(() => setStoryStatus(s.id, on ? "done" : "todo"));
</script>

<div class="head">
  <div class="seg" role="group" aria-label="Vue du backlog">
    <button class:on={view === "order"} onclick={() => (view = "order")} title="Les dépendances d'abord, puis la priorité">Ordre conseillé</button>
    <button class:on={view === "priority"} onclick={() => (view = "priority")}>Par priorité</button>
    <button class:on={view === "done"} onclick={() => (view = "done")}>Terminées {totals.done ? `(${totals.done})` : ""}</button>
  </div>
  <span class="muted small">{totals.open} à faire · {totals.pointsLeft} pts restants{totals.pointsDone ? ` · ${totals.pointsDone} pts faits` : ""}</span>
  <span class="grow"></span>
  <button class="small-btn" onclick={() => (dialog = { story: null })}><Icon name="plus" size={13} /> Story</button>
</div>

{#if stories.length === 0}
  <p class="muted small">Écris tes user stories (« En tant que …, je veux …, afin de … »), donne-leur une priorité et indique de quelles autres elles dépendent : LifeOS calcule l'ordre dans lequel les faire.</p>
{/if}

{#if view === "order"}
  {#if ordered.cyclic.length}
    <div class="warn">
      <Icon name="git-branch" size={14} />
      <span>Dépendances en boucle entre {ordered.cyclic.map((s) => `#${s.number}`).join(", ")} : impossible de les ordonner. Retire un des liens.</span>
    </div>
  {/if}
  <ol class="stories">
    {#each ordered.order as s, i (s.id)}
      {@render row(s, i + 1)}
    {/each}
    {#each ordered.cyclic as s (s.id)}
      {@render row(s, null)}
    {/each}
  </ol>
{:else if view === "priority"}
  {#each STORY_PRIORITIES as p (p.id)}
    {@const group = stories.filter((s) => s.status !== "done" && s.priority === p.id).sort((a, b) => a.position - b.position || a.number - b.number)}
    {#if group.length}
      <p class="group"><span class="pdot" style:background={p.color}></span> {p.label} <span class="muted">{group.length}</span></p>
      <ol class="stories">
        {#each group as s, i (s.id)}
          {@render row(s, null, { first: i === 0, last: i === group.length - 1 })}
        {/each}
      </ol>
    {/if}
  {/each}
{:else}
  {#if done.length === 0}<p class="muted small">Aucune story terminée.</p>{/if}
  <ol class="stories">
    {#each done as s (s.id)}{@render row(s, null)}{/each}
  </ol>
{/if}

<form class="inline" onsubmit={quickAdd}>
  <input bind:value={newTitle} placeholder="Nouvelle user story…" aria-label="Nouvelle user story" />
  <Select label="Priorité" up value={String(newPriority)} onchange={(v) => (newPriority = Number(v) as StoryPriority)}
    options={STORY_PRIORITIES.map((p) => ({ value: String(p.id), label: p.short, color: p.color }))} />
  <button type="submit" disabled={!newTitle.trim()}><Icon name="plus" size={14} /></button>
</form>

{#snippet row(s: Story, rank: number | null, arrows?: { first: boolean; last: boolean })}
  {@const wait = blockers(s, stories)}
  {@const pr = storyPriority(s.priority)}
  <li class:done={s.status === "done"} class:blocked={wait.length > 0 && s.status !== "done"}>
    {#if rank !== null}<span class="rank">{rank}</span>{/if}
    <input type="checkbox" checked={s.status === "done"} onchange={(e) => toggleDone(s, e.currentTarget.checked)} aria-label="Story terminée" />
    <button class="main" onclick={() => (dialog = { story: s })}>
      <span class="num">#{s.number}</span>
      <span class="t">{s.title}</span>
    </button>
    {#if s.status === "doing"}<span class="tag doing">en cours</span>{/if}
    {#if wait.length && s.status !== "done"}
      <span class="tag lock" title="À faire d'abord : {wait.map((w) => `#${w.number} ${w.title}`).join(', ')}">
        <Icon name="lock" size={11} /> {wait.map((w) => `#${w.number}`).join(" ")}
      </span>
    {:else if s.dependsOn.length}
      <span class="tag" title="Dépend de">← {s.dependsOn.map((d) => `#${num(d)}`).join(" ")}</span>
    {/if}
    <span class="prio" style:color={pr.color} title={pr.label}>{pr.short}</span>
    <span class="pts" title="Estimation">{s.points ?? "–"}</span>
    {#if arrows}
      <button class="icon-btn" disabled={arrows.first} onclick={() => move(s, -1)} aria-label="Monter #{s.number}"><Icon name="chevron-left" size={13} /></button>
      <button class="icon-btn" disabled={arrows.last} onclick={() => move(s, 1)} aria-label="Descendre #{s.number}"><Icon name="chevron-right" size={13} /></button>
    {/if}
  </li>
{/snippet}

{#if dialog}
  <StoryDialog story={dialog.story} all={stories} onsave={save}
    ondelete={dialog.story ? remove : undefined} ontask={dialog.story ? toTask : undefined}
    oncancel={() => (dialog = null)} />
{/if}

<style>
  .head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { border: none; border-radius: 0; background: transparent; color: var(--text-muted); padding: 4px 10px; font-size: 12px; cursor: pointer; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  button { font: inherit; cursor: pointer; }
  .small-btn {
    display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px;
  }
  .warn {
    display: flex; align-items: center; gap: 8px; padding: 8px 10px; margin-bottom: 8px; border-radius: 8px;
    color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); font-size: 13px;
  }
  .group { display: flex; align-items: center; gap: 7px; margin: 10px 0 4px; font-size: 12px; font-weight: 600; color: var(--text-muted); }
  .pdot { width: 8px; height: 8px; border-radius: 50%; }
  .stories { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; background: var(--surface); min-width: 0; }
  li.blocked { opacity: 0.75; }
  li.done .t { text-decoration: line-through; color: var(--text-muted); }
  li input[type="checkbox"] { accent-color: var(--accent); width: 16px; height: 16px; flex-shrink: 0; }
  .rank {
    display: grid; place-items: center; min-width: 22px; height: 22px; border-radius: 6px; flex-shrink: 0;
    background: var(--accent-soft); color: var(--accent); font: 12px var(--mono);
  }
  .main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; background: none; border: none; padding: 0; color: var(--text); text-align: left; }
  .main:hover .t { color: var(--accent); }
  .num { font: 12px var(--mono); color: var(--text-muted); flex-shrink: 0; }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag { display: inline-flex; align-items: center; gap: 4px; font: 11px var(--mono); padding: 1px 7px; border-radius: 999px; background: var(--surface-strong); color: var(--text-muted); white-space: nowrap; }
  .tag.lock { color: var(--warn); }
  .tag.doing { font-family: var(--font); color: var(--accent); }
  .prio { font-size: 11px; font-weight: 600; width: 44px; text-align: right; flex-shrink: 0; }
  .pts {
    display: grid; place-items: center; min-width: 24px; height: 20px; padding: 0 4px; border-radius: 6px; flex-shrink: 0;
    border: 1px solid var(--border); font: 11px var(--mono); color: var(--text-muted);
  }
  .icon-btn { display: grid; place-items: center; padding: 3px; background: none; border: none; color: var(--text-muted); border-radius: 6px; }
  .icon-btn :global(svg) { transform: rotate(90deg); }
  .icon-btn:hover { color: var(--text); background: var(--surface-strong); }
  .icon-btn:disabled { opacity: 0.25; cursor: default; }
  .inline { display: flex; gap: 6px; margin-top: 10px; }
  .inline input {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px;
    color: var(--text); font: inherit; font-size: 13px; outline: none;
  }
  .inline input { flex: 1; min-width: 0; }
  .inline input:focus { border-color: var(--accent); }
  .inline button[type="submit"] {
    display: grid; place-items: center; padding: 6px 9px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px;
  }
  .inline button:disabled { opacity: 0.4; cursor: default; }
</style>
