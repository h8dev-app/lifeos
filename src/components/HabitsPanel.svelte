<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import CategoryIcon from "./CategoryIcon.svelte";
  import { app, guard, reloadEntries, say } from "../lib/app.svelte";
  import { addSub, checkIn, createHabit, deleteSub, listCheckins, renameHabit, renameSub, restoreSub, setGoal } from "../lib/db/habits";
  import { deleteEntry, restoreEntry, type RecentEntry } from "../lib/db/entries";
  import { deleteCategory, restoreCategory } from "../lib/db/categories";
  import { habitCounts, weekStart } from "../lib/habits/habits";
  import { streakFor } from "../lib/stats/streaks";
  import { addDays, formatDay, toLocalDate } from "../lib/dates";
  import { formatEntryData } from "../lib/format";
  import { formatTime } from "../lib/clock";
  import { clock } from "../lib/now.svelte";
  import { portal } from "../lib/ui/portal";
  import { onEscape } from "../lib/overlay";
  import type { Category } from "../lib/types";

  // "Mes habitudes": each habit, its sub-habits and how often it was done,
  // where its +1 came from, its weekly goal; create, rename, delete.
  let { onclose }: { onclose: () => void } = $props();

  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  // svelte-ignore state_referenced_locally
  let selected = $state<string>(app.habitPanel || "");
  $effect(() => { if (!selected && habits[0]) selected = habits[0].id; });
  const habit = $derived(habits.find((h) => h.id === selected));
  const subs = $derived(app.habitSubs.filter((s) => s.habitId === selected));

  // Last 120 days of check-ins (counts, streaks, history).
  let entries = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    guard(() => listCheckins(new Date(Date.now() - 120 * 86_400_000).toISOString())).then((l) => (entries = l ?? []));
  });
  const mine = $derived(entries.filter((e) => e.categoryId === selected));
  const counts = $derived(habitCounts(entries, selected, clock.today));
  const streak = $derived(streakFor(mine.map((e) => toLocalDate(new Date(e.occurredAt))), clock.today));
  const goal = $derived(app.habitGoals.get(selected) ?? null);
  // This week, day by day (Monday → Sunday).
  const week = $derived.by(() => {
    const mon = weekStart(clock.today);
    return Array.from({ length: 7 }, (_, i) => {
      const day = addDays(mon, i);
      return { day, n: mine.filter((e) => toLocalDate(new Date(e.occurredAt)) === day).length, future: day > clock.today };
    });
  });

  onMount(() => onEscape(() => { onclose(); return true; }));

  // ------------------------------------------------------------ actions
  async function plusOne(subId: string | null, label: string) {
    const id = await guard(async () => { const r = await checkIn(selected, subId); await reloadEntries(); return r; });
    if (id) say(`${label} +1`, "ok", { label: "Annuler", run: () => guard(async () => { await deleteEntry(id); await reloadEntries(); }) });
  }
  async function removeEntry(e: RecentEntry) {
    const ok = await guard(async () => { await deleteEntry(e.id); await reloadEntries(); return true; });
    if (ok) say("Retiré.", "ok", { label: "Annuler", run: () => guard(async () => { await restoreEntry(e.id); await reloadEntries(); }) });
  }

  let newSub = $state("");
  async function addSubNow() {
    const name = newSub.trim();
    if (!name) return;
    if (await guard(async () => { await addSub(selected, name); await reloadEntries(); return true; })) newSub = "";
  }
  let editingSub = $state<string | null>(null);
  async function renameSubNow(id: string, e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    editingSub = null;
    await guard(async () => { await renameSub(id, v); await reloadEntries(); });
  }
  async function removeSub(id: string, name: string) {
    const ok = await guard(async () => { await deleteSub(id); await reloadEntries(); return true; });
    if (ok) say(`« ${name} » retirée (ses +1 restent comptés pour l'habitude).`, "ok", {
      label: "Annuler", run: () => guard(async () => { await restoreSub(id); await reloadEntries(); }),
    });
  }

  async function setGoalNow(n: number | null) {
    await guard(async () => { await setGoal(selected, n); await reloadEntries(); });
  }

  let renaming = $state(false);
  async function renameNow(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    renaming = false;
    if (habit && v.trim() && v.trim() !== habit.name) await guard(async () => { await renameHabit(habit.id, v, habit.icon); await reloadEntries(); });
  }

  let confirmDelete = $state(false);
  async function removeHabit(h: Category) {
    confirmDelete = false;
    const d = await guard(async () => { const r = await deleteCategory(h); await reloadEntries(); return r; });
    if (d) {
      selected = "";
      say(`Habitude « ${h.name} » supprimée.`, "ok", { label: "Annuler", run: () => guard(async () => { await restoreCategory(d); await reloadEntries(); }) });
    }
  }

  // New habit
  let creating = $state(false);
  let form = $state({ name: "", subs: "", goal: "" });
  const ICONS = ["dumbbell", "book-open", "graduation-cap", "music", "footprints", "bike", "chef-hat", "droplet", "moon", "heart", "code", "coffee"] as const;
  let icon = $state<string>("dumbbell");
  async function create(e: SubmitEvent) {
    e.preventDefault();
    const id = await guard(async () => {
      const r = await createHabit(form.name, icon, form.subs.split(","), Number(form.goal) || null);
      await reloadEntries();
      return r;
    });
    if (id) {
      creating = false;
      selected = id;
      say(`Habitude « ${form.name.trim()} » créée.`, "ok");
      form = { name: "", subs: "", goal: "" };
    }
  }

  const subName = (id: string | null) => app.habitSubs.find((s) => s.id === id)?.name;
  const sourceOf = (e: RecentEntry) =>
    e.externalId?.startsWith("event:") ? { icon: "calendar" as const, label: "agenda" }
    : e.source === "ai" ? { icon: "sparkles" as const, label: "IA" }
    : { icon: "check" as const, label: "à la main" };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={onclose}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="panel glass-strong" role="dialog" aria-modal="true" aria-labelledby="hp-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <aside>
      <h2 id="hp-title"><Icon name="flame" size={18} /> Mes habitudes</h2>
      <ul>
        {#each habits as h (h.id)}
          {@const c = habitCounts(entries, h.id, clock.today)}
          {@const g = app.habitGoals.get(h.id)}
          <li>
            <button class:on={h.id === selected && !creating} onclick={() => { selected = h.id; creating = false; confirmDelete = false; }}>
              <CategoryIcon icon={h.icon} color={h.color} size={16} />
              <span class="hn">{h.name}</span>
              <span class="hw" title="Cette semaine">{c.week}{g ? `/${g}` : ""}</span>
            </button>
          </li>
        {/each}
      </ul>
      <button class="ui-btn ghost newh" onclick={() => (creating = true)}><Icon name="plus" size={14} /> Nouvelle habitude</button>
    </aside>

    <section>
      <button class="ui-btn ghost icon close" onclick={onclose} aria-label="Fermer"><Icon name="x" size={16} /></button>
      {#if creating || !habit}
        <form class="create" onsubmit={create}>
          <h3>Nouvelle habitude</h3>
          <label><span>Nom</span><input bind:value={form.name} placeholder="ex. Sport, Lecture, Devoirs" /></label>
          <span class="lbl">Icône</span>
          <div class="icons">
            {#each ICONS as ic (ic)}
              <button type="button" class:on={icon === ic} onclick={() => (icon = ic)} aria-label={ic}><Icon name={ic} size={16} /></button>
            {/each}
          </div>
          <label><span>Sous-habitudes <small>(facultatif, séparées par des virgules)</small></span><input bind:value={form.subs} placeholder="ex. Salle, Course, Natation" /></label>
          <label><span>Objectif <small>(fois par semaine, facultatif)</small></span><input bind:value={form.goal} inputmode="numeric" placeholder="ex. 3" /></label>
          <p class="hint">Elle devient une commande (<code>/{form.name ? form.name.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-") : "sport"}</code>), et chaque sous-habitude aussi (<code>/salle</code>).</p>
          <div class="row">
            {#if habits.length}<button type="button" class="ui-btn ghost" onclick={() => (creating = false)}>Annuler</button>{/if}
            <button type="submit" class="ui-btn primary" disabled={!form.name.trim()}>Créer</button>
          </div>
        </form>
      {:else}
        <header>
          <CategoryIcon icon={habit.icon} color={habit.color} size={22} />
          {#if renaming}
            <!-- svelte-ignore a11y_autofocus -->
            <input class="rename" value={habit.name} autofocus onblur={renameNow} onkeydown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); if (e.key === "Escape") { e.stopPropagation(); renaming = false; } }} />
          {:else}
            <button class="title" onclick={() => (renaming = true)} title="Renommer">{habit.name}</button>
          {/if}
          <code>/{habit.slug}</code>
          <span class="grow"></span>
          <button class="ui-btn primary" onclick={() => plusOne(null, habit.name)}><Icon name="plus" size={14} /> +1</button>
        </header>

        <div class="stats">
          <div><b>{counts.today}</b><span>aujourd'hui</span></div>
          <div><b>{counts.week}{goal ? `/${goal}` : ""}</b><span>cette semaine</span></div>
          <div><b>{counts.month}</b><span>ce mois</span></div>
          <div><b>{streak.current}</b><span>jour{streak.current > 1 ? "s" : ""} d'affilée</span></div>
        </div>
        <div class="weekrow" aria-label="Cette semaine">
          {#each week as d (d.day)}
            <span class="wd" class:done={d.n > 0} class:future={d.future} class:today={d.day === clock.today} title="{formatDay(d.day)} : {d.n}">
              {new Date(d.day + "T12:00").toLocaleDateString("fr-FR", { weekday: "narrow" })}{#if d.n > 1}<i>{d.n}</i>{/if}
            </span>
          {/each}
        </div>

        <h4>Sous-habitudes <small>chacune compte aussi pour {habit.name}</small></h4>
        <ul class="subs">
          {#each subs as s (s.id)}
            <li>
              {#if editingSub === s.id}
                <!-- svelte-ignore a11y_autofocus -->
                <input value={s.name} autofocus onblur={(e) => renameSubNow(s.id, e)} onkeydown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); if (e.key === "Escape") { e.stopPropagation(); editingSub = null; } }} />
              {:else}
                <button class="sname" onclick={() => (editingSub = s.id)} title="Renommer">{s.name}</button>
              {/if}
              <span class="sc">{counts.bySub.get(s.id) ?? 0} fois</span>
              <button class="ui-btn sm" onclick={() => plusOne(s.id, `${habit.name} › ${s.name}`)}>+1</button>
              <button class="ui-btn sm ghost icon" onclick={() => removeSub(s.id, s.name)} aria-label="Retirer {s.name}" title="Retirer"><Icon name="trash-2" size={13} /></button>
            </li>
          {/each}
          <li class="addsub">
            <input bind:value={newSub} placeholder="Ajouter (ex. Salle, Course)" onkeydown={(e) => { if (e.key === "Enter") addSubNow(); }} />
            <button class="ui-btn sm" onclick={addSubNow} disabled={!newSub.trim()}><Icon name="plus" size={13} /> Ajouter</button>
          </li>
        </ul>

        <h4>Objectif</h4>
        <div class="goal">
          <span class="ui-seg" role="radiogroup" aria-label="Objectif par semaine">
            <button role="radio" aria-checked={goal === null} onclick={() => setGoalNow(null)}>Aucun</button>
            {#each [1, 2, 3, 4, 5, 7] as n (n)}
              <button role="radio" aria-checked={goal === n} onclick={() => setGoalNow(n)}>{n}×</button>
            {/each}
          </span>
          <span class="hint">par semaine</span>
        </div>

        <h4>Comment ça compte</h4>
        <p class="how">
          Un clic dans le bloc « Habitudes du jour », <code>/{habit.slug}</code>{#if subs[0]}{" "}ou <code>/{subs[0].name.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "")}</code>{/if},
          ou un rendez-vous de l'agenda (« {subs[0]?.name ?? habit.name} 19h ») : +1 une fois l'heure passée.
        </p>

        <h4>Historique</h4>
        {#if mine.length === 0}
          <p class="hint">Rien encore.</p>
        {:else}
          <ul class="hist">
            {#each mine.slice(0, 30) as e (e.id)}
              {@const src = sourceOf(e)}
              <li>
                <span class="hd">{formatDay(toLocalDate(new Date(e.occurredAt)))} · {formatTime(new Date(e.occurredAt))}</span>
                <span class="hs">{subName(e.subId) ?? habit.name}</span>
                <span class="hx">{formatEntryData(habit, e.data)}</span>
                <span class="hsrc" title="Comment il a été compté"><Icon name={src.icon} size={11} /> {src.label}</span>
                <button class="ui-btn sm ghost icon" onclick={() => removeEntry(e)} aria-label="Retirer" title="Retirer"><Icon name="trash-2" size={13} /></button>
              </li>
            {/each}
          </ul>
        {/if}

        <div class="danger-zone">
          {#if confirmDelete}
            <span>Supprimer « {habit.name} » et masquer son historique ?</span>
            <button class="ui-btn sm danger" onclick={() => removeHabit(habit)}>Supprimer</button>
            <button class="ui-btn sm ghost" onclick={() => (confirmDelete = false)}>Non</button>
          {:else}
            <button class="ui-btn sm ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={13} /> Supprimer l'habitude</button>
          {/if}
        </div>
      {/if}
    </section>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: grid; place-items: center; padding: 24px; }
  .panel { display: grid; grid-template-columns: 220px minmax(0, 1fr); width: min(860px, 100%); height: min(600px, 100%); border-radius: var(--radius); overflow: hidden; }
  aside { display: flex; flex-direction: column; gap: 6px; padding: 16px 10px; border-right: 1px solid var(--border); background: color-mix(in srgb, var(--text) 3%, transparent); min-height: 0; overflow: auto; }
  h2 { display: flex; align-items: center; gap: 8px; margin: 0 6px 8px; font-size: var(--fs-lg); }
  h2 :global(svg) { color: var(--accent); }
  aside ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  aside li button {
    width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: none; border-radius: var(--r-sm);
    background: none; color: var(--text-2); font: inherit; font-size: var(--fs-sm); text-align: left; cursor: pointer;
  }
  aside li button:hover { background: var(--surface); color: var(--text); }
  aside li button.on { background: var(--surface-strong); color: var(--text); }
  .hn { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hw { font-size: var(--fs-xs); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .newh { justify-content: flex-start; margin-top: 4px; }
  section { position: relative; min-height: 0; overflow: auto; padding: 18px 22px 22px; }
  .close { position: absolute; top: 10px; right: 10px; }
  header { display: flex; align-items: center; gap: 10px; padding-right: 36px; }
  .title { padding: 0; border: none; background: none; color: var(--text); font: 600 var(--fs-xl) var(--font); cursor: text; }
  .rename { font: 600 var(--fs-lg) var(--font); }
  header code, .how code, .hint code { font-family: var(--mono); font-size: var(--fs-xs); color: var(--text-2); }
  .grow { flex: 1; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; }
  .stats div { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface); }
  .stats b { font-size: var(--fs-xl); font-variant-numeric: tabular-nums; }
  .stats span { font-size: var(--fs-xs); color: var(--text-muted); }
  .weekrow { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 10px; }
  .wd {
    position: relative; display: grid; place-items: center; height: 30px; border-radius: var(--r-sm); border: 1px solid var(--border);
    font-size: var(--fs-xs); color: var(--text-muted); text-transform: uppercase;
  }
  .wd.done { background: color-mix(in srgb, var(--ok) 22%, transparent); border-color: color-mix(in srgb, var(--ok) 55%, transparent); color: var(--text); }
  .wd.today { box-shadow: 0 0 0 1px var(--accent); }
  .wd.future { opacity: 0.45; }
  .wd i { position: absolute; top: -6px; right: -4px; padding: 0 4px; border-radius: 6px; background: var(--ok); color: #fff; font: 600 10px var(--font); font-style: normal; }
  h4 { display: flex; align-items: baseline; gap: 8px; margin: 18px 0 8px; font-size: var(--fs-sm); }
  h4 small { font-weight: 400; color: var(--text-muted); font-size: var(--fs-xs); }
  .subs, .hist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .subs li { display: flex; align-items: center; gap: 8px; padding: 4px 6px 4px 10px; border-radius: var(--r-sm); background: var(--surface); }
  .sname { flex: 1; padding: 0; border: none; background: none; color: var(--text); font: 500 var(--fs-sm) var(--font); text-align: left; cursor: text; }
  .sc { font-size: var(--fs-xs); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .addsub { background: none !important; padding-left: 0 !important; }
  input {
    flex: 1; min-width: 0; padding: 7px 10px; border-radius: var(--r-sm); border: 1px solid var(--border);
    background: var(--surface); color: var(--text); font: inherit; outline: none;
  }
  input:focus { border-color: var(--accent); }
  .goal { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .hint, .how { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .hist li { display: grid; grid-template-columns: 150px 110px 1fr auto auto; align-items: center; gap: 10px; padding: 5px 6px 5px 10px; border-radius: var(--r-sm); font-size: var(--fs-sm); }
  .hist li:hover { background: var(--surface); }
  .hd { color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  .hs { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hx { color: var(--text-2); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hsrc { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-2xs); color: var(--text-muted); }
  .danger-zone { display: flex; align-items: center; gap: 8px; margin-top: 22px; padding-top: 12px; border-top: 1px solid var(--border); font-size: var(--fs-sm); }
  .create { display: flex; flex-direction: column; gap: 10px; max-width: 480px; }
  .create h3 { margin: 0 0 4px; font-size: var(--fs-xl); }
  .create label { display: flex; flex-direction: column; gap: 4px; }
  .create label span, .lbl { font-size: var(--fs-xs); color: var(--text-2); }
  .create small { color: var(--text-muted); }
  .icons { display: flex; flex-wrap: wrap; gap: 6px; }
  .icons button { display: grid; place-items: center; width: 34px; height: 34px; border-radius: var(--r-sm); border: 1px solid var(--border); background: none; color: var(--text-2); cursor: pointer; }
  .icons button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
  .row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
  @media (max-width: 760px) {
    .panel { grid-template-columns: 1fr; }
    aside { border-right: none; border-bottom: 1px solid var(--border); max-height: 160px; }
  }
</style>
