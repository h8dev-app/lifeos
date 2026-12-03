<script lang="ts">
  import Icon from "../Icon.svelte";
  import LinksBox from "../links/LinksBox.svelte";
  import { app, done, guard, reloadProjects, say } from "../../lib/app.svelte";
  import { addIdea, deleteIdea, listIdeas, restoreIdea, updateIdea } from "../../lib/db/ideas";
  import { addLink } from "../../lib/db/links";
  import { createProject } from "../../lib/db/projects";
  import { CRITERIA, iceScore, IDEA_STATUS, sortIdeas, type Idea, type IdeaStatus } from "../../lib/ideas/ideas";

  // Projets › Idées: note an idea in a second (here or /idee), score it on
  // impact / confidence / ease, write its first test, then make it a
  // project or a goal (linked to the idea).
  let ideas = $state<Idea[]>([]);
  let loaded = $state(false);
  let text = $state("");
  let filter = $state<"open" | "adopted" | "dropped">("open");
  let openId = $state<string | null>(null);

  $effect(() => {
    void app.ideasVersion;
    guard(listIdeas).then((l) => { if (l) ideas = l; loaded = true; });
  });
  $effect(() => {
    if (app.openIdeaId) { openId = app.openIdeaId; filter = "open"; app.openIdeaId = null; }
  });

  const shown = $derived(sortIdeas(ideas).filter((i) => filter === "open" ? i.status === "new" || i.status === "testing" : i.status === filter));
  const counts = $derived({
    open: ideas.filter((i) => i.status === "new" || i.status === "testing").length,
    adopted: ideas.filter((i) => i.status === "adopted").length,
    dropped: ideas.filter((i) => i.status === "dropped").length,
  });

  async function add() {
    const t = text.trim();
    if (!t) return;
    const id = await guard(() => addIdea(t));
    if (!id) return;
    text = "";
    openId = id;
    app.ideasVersion++;
  }
  async function save(i: Idea) {
    ideas = ideas.map((x) => (x.id === i.id ? i : x));
    await guard(() => updateIdea(i));
  }
  async function remove(i: Idea) {
    if (!(await done(() => deleteIdea(i.id)))) return;
    app.ideasVersion++;
    say("Idée supprimée.", "ok", { label: "Annuler", run: async () => { await restoreIdea(i.id); app.ideasVersion++; } });
  }
  async function toProject(i: Idea) {
    const p = await guard(() => createProject({ name: i.title, description: [i.note, i.firstTest && `Premier test : ${i.firstTest}`].filter(Boolean).join("\n\n") || null }));
    if (!p) return;
    await guard(() => addLink({ kind: "idea", id: i.id }, { kind: "project", id: p.id }));
    await save({ ...i, status: "adopted" });
    await reloadProjects();
    app.linksVersion++;
    say(`Projet « ${p.name} » créé.`, "ok");
    app.openProjectId = p.id;
    app.projectsTab = "projects";
  }
  function toGoal(i: Idea) {
    app.goalDraft = { name: i.title, linkTo: { kind: "idea", id: i.id } };
    app.projectsTab = "goals";
  }
</script>

<div class="ideas">
  <form class="add glass" onsubmit={(e) => { e.preventDefault(); add(); }}>
    <Icon name="sparkles" size={16} />
    <input bind:value={text} placeholder="Une idée ? Note-la ici (ou /idee depuis n'importe où)" aria-label="Nouvelle idée" />
    <button type="submit" class="ui-btn primary sm" disabled={!text.trim()}>Ajouter</button>
  </form>
  <div class="bar">
    <div class="ui-seg" role="tablist" aria-label="Idées">
      <button type="button" role="tab" aria-selected={filter === "open"} onclick={() => (filter = "open")}>À explorer <span class="n">{counts.open}</span></button>
      <button type="button" role="tab" aria-selected={filter === "adopted"} onclick={() => (filter = "adopted")}>Adoptées <span class="n">{counts.adopted}</span></button>
      <button type="button" role="tab" aria-selected={filter === "dropped"} onclick={() => (filter = "dropped")}>Abandonnées <span class="n">{counts.dropped}</span></button>
    </div>
    <p class="hint">Note chaque idée de 1 à 5 : <b>impact</b>, <b>confiance</b>, <b>facilité</b>. Les mieux notées montent ; teste la première avant d'en faire un projet.</p>
  </div>

  {#if !loaded}
    <p class="muted">…</p>
  {:else if !shown.length}
    <div class="ui-empty glass"><b>{filter === "open" ? "Aucune idée à explorer" : "Rien ici"}</b>Une idée de service, de client, d'appli… note-la sans la juger, tu la noteras après.</div>
  {:else}
    <ul class="list">
      {#each shown as i (i.id)}
        {@const score = iceScore(i)}
        <li class="glass" class:open={openId === i.id} class:dropped={i.status === "dropped"}>
          <div class="head">
            <button type="button" class="score" class:hi={score >= 7} title="Score ICE sur 10" onclick={() => (openId = openId === i.id ? null : i.id)}>{score}</button>
            {#if openId === i.id}
              <input class="title" value={i.title} onblur={(e) => { if (e.currentTarget.value.trim() && e.currentTarget.value !== i.title) save({ ...i, title: e.currentTarget.value }); }}
                onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} aria-label="Titre de l'idée" />
            {:else}
              <button type="button" class="tt" onclick={() => (openId = i.id)}>{i.title}{#if i.firstTest}<small>Test : {i.firstTest}</small>{/if}</button>
            {/if}
            <span class="ui-badge" class:ok={i.status === "adopted"} class:warn={i.status === "testing"}>{IDEA_STATUS[i.status]}</span>
            <button type="button" class="ui-btn ghost icon sm" onclick={() => (openId = openId === i.id ? null : i.id)} aria-label={openId === i.id ? "Replier" : "Déplier"}>
              <Icon name={openId === i.id ? "chevron-down" : "chevron-right"} size={14} />
            </button>
          </div>
          {#if openId === i.id}
            <div class="body">
              <div class="crit">
                {#each CRITERIA as c (c.key)}
                  <div class="c" title={c.hint}>
                    <span>{c.label}</span>
                    <span class="dots" role="radiogroup" aria-label={c.label}>
                      {#each [1, 2, 3, 4, 5] as n (n)}
                        <button type="button" role="radio" aria-checked={i[c.key] === n} aria-label="{c.label} {n}" class:on={i[c.key] >= n}
                          onclick={() => save({ ...i, [c.key]: n })}></button>
                      {/each}
                    </span>
                  </div>
                {/each}
              </div>
              <label class="f"><span>Premier test <small>(le plus petit essai pour savoir si ça vaut le coup)</small></span>
                <input value={i.firstTest} placeholder="Ex. proposer l'offre à 3 commerçants cette semaine"
                  onblur={(e) => { if (e.currentTarget.value !== i.firstTest) save({ ...i, firstTest: e.currentTarget.value }); }} />
              </label>
              <label class="f"><span>Notes</span>
                <textarea rows="3" value={i.note} placeholder="Pour qui, pourquoi, comment…" onblur={(e) => { if (e.currentTarget.value !== i.note) save({ ...i, note: e.currentTarget.value }); }}></textarea>
              </label>
              <LinksBox self={{ kind: "idea", id: i.id }} />
              <div class="acts">
                <div class="ui-seg sm" role="radiogroup" aria-label="Statut">
                  {#each Object.entries(IDEA_STATUS) as [v, l] (v)}
                    <button type="button" role="radio" aria-checked={i.status === v} onclick={() => save({ ...i, status: v as IdeaStatus })}>{l}</button>
                  {/each}
                </div>
                <span class="grow"></span>
                <button type="button" class="ui-btn sm" onclick={() => toGoal(i)}><Icon name="goal" size={13} /> En faire un objectif</button>
                <button type="button" class="ui-btn sm primary" onclick={() => toProject(i)}><Icon name="briefcase" size={13} /> En faire un projet</button>
                <button type="button" class="ui-btn ghost icon sm" onclick={() => remove(i)} aria-label="Supprimer l'idée"><Icon name="trash-2" size={13} /></button>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .ideas { display: flex; flex-direction: column; gap: var(--sp-3); }
  .add { display: flex; align-items: center; gap: 10px; padding: 6px 8px 6px 14px; border-radius: var(--radius); color: var(--accent); }
  .add input { flex: 1; min-width: 0; padding: 8px 0; border: none; background: none; color: var(--text); font: inherit; font-size: var(--fs-md); outline: none; }
  .bar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .n { opacity: 0.6; margin-left: 2px; }
  .hint { margin: 0; flex: 1; min-width: 260px; font-size: var(--fs-xs); color: var(--text-muted); }
  .hint b { color: var(--text-2); }
  .muted { color: var(--text-muted); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .list li { border-radius: var(--r-md); padding: 6px 8px; }
  .list li.dropped { opacity: 0.6; }
  .head { display: flex; align-items: center; gap: 10px; }
  .score { flex-shrink: 0; width: 40px; height: 32px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font: 700 var(--fs-sm) var(--font); font-variant-numeric: tabular-nums; cursor: pointer; }
  .score.hi { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 50%, transparent); }
  .tt { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 4px 0; border: none; background: none; color: var(--text); font: 500 var(--fs-md) var(--font); text-align: left; cursor: pointer; }
  .tt small { font-size: var(--fs-xs); font-weight: 400; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title { flex: 1; min-width: 0; padding: 6px 9px; border-radius: 8px; border: 1px solid var(--accent); background: var(--surface); color: var(--text); font: 600 var(--fs-md) var(--font); outline: none; }
  .body { display: flex; flex-direction: column; gap: 10px; padding: 10px 4px 6px 50px; }
  .crit { display: flex; gap: 18px; flex-wrap: wrap; }
  .c { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); color: var(--text-2); }
  .dots { display: inline-flex; gap: 3px; }
  .dots button { width: 16px; height: 16px; padding: 0; border-radius: 50%; border: 1.5px solid var(--border); background: none; cursor: pointer; }
  .dots button.on { background: var(--accent); border-color: var(--accent); }
  .f { display: flex; flex-direction: column; gap: 4px; font-size: var(--fs-xs); color: var(--text-muted); }
  .f input, .f textarea { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; resize: vertical; }
  .f input:focus, .f textarea:focus { border-color: var(--accent); }
  .acts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .grow { flex: 1; }
</style>
