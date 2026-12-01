<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import CategoryIcon from "../components/CategoryIcon.svelte";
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
  import { slugify } from "../lib/parsing/slash";
  import type { Category } from "../lib/types";

  // Habitudes: the list on the left; on the right the chosen habit: +1 / −1
  // for it and each sub-habit (Sport › Salle, Course…), its numbers, its
  // weekly goal, its history; create, rename, delete.
  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  let selected = $state<string>(app.openHabitId ?? "");
  $effect(() => {
    if (app.openHabitId) { selected = app.openHabitId; creating = false; app.openHabitId = null; }
  });
  let creating = $state(false);
  $effect(() => { if (!creating && !habits.some((h) => h.id === selected) && habits[0]) selected = habits[0].id; });
  const habit = $derived(habits.find((h) => h.id === selected));
  const subs = $derived(app.habitSubs.filter((s) => s.habitId === selected));

  // Last 120 days of +1 (counts, streak, history).
  let entries = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    guard(() => listCheckins(new Date(Date.now() - 120 * 86_400_000).toISOString())).then((l) => (entries = l ?? []));
  });
  const isToday = (e: RecentEntry) => toLocalDate(new Date(e.occurredAt)) === clock.today;
  const mine = $derived(entries.filter((e) => e.categoryId === selected));
  const counts = $derived(habitCounts(entries, selected, clock.today));
  const streak = $derived(streakFor(mine.map((e) => toLocalDate(new Date(e.occurredAt))), clock.today));
  const goal = $derived(app.habitGoals.get(selected) ?? null);
  const week = $derived.by(() => {
    const mon = weekStart(clock.today);
    return Array.from({ length: 7 }, (_, i) => {
      const day = addDays(mon, i);
      return { day, n: mine.filter((e) => toLocalDate(new Date(e.occurredAt)) === day).length, future: day > clock.today };
    });
  });
  /** Today's +1 of a sub-habit ("" = the habit itself, without sub-habit). */
  const todayOf = (subId: string) => mine.filter((e) => isToday(e) && (e.subId ?? "") === subId);

  // ------------------------------------------------------------ +1 / −1
  let busy = $state(false);
  async function plus(subId: string | null, label: string) {
    if (busy || !habit) return;
    busy = true;
    const id = habit.id;
    await guard(async () => { await checkIn(id, subId); await reloadEntries(); });
    busy = false;
    say(`${label} +1`, "ok");
  }
  async function minus(subId: string, label: string) {
    const list = todayOf(subId);
    const last = list[0]; // newest first
    if (busy || !last) return;
    busy = true;
    await guard(async () => { await deleteEntry(last.id); await reloadEntries(); });
    busy = false;
    say(`${label} −1`, "info");
  }
  async function removeEntry(e: RecentEntry) {
    const ok = await guard(async () => { await deleteEntry(e.id); await reloadEntries(); return true; });
    if (ok) say("Retiré de l'historique.", "ok", { label: "Annuler", run: () => guard(async () => { await restoreEntry(e.id); await reloadEntries(); }) });
  }

  // ------------------------------------------------------------ sub-habits
  let addingSub = $state(false);
  let newSub = $state("");
  async function addSubNow() {
    const name = newSub.trim();
    if (!name || !habit) { addingSub = false; return; }
    const id = habit.id;
    if (await guard(async () => { await addSub(id, name); await reloadEntries(); return true; })) {
      say(`Sous-habitude « ${name} » ajoutée : /${slugify(name)} et l'agenda (« ${name} 19h ») la comptent.`, "ok");
      newSub = "";
      addingSub = false;
    }
  }
  let editingSub = $state<string | null>(null);
  async function renameSubNow(id: string, e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    editingSub = null;
    await guard(async () => { await renameSub(id, v); await reloadEntries(); });
  }
  async function removeSub(id: string, name: string) {
    const ok = await guard(async () => { await deleteSub(id); await reloadEntries(); return true; });
    if (ok) say(`« ${name} » retirée. Ses +1 passés comptent toujours pour l'habitude.`, "ok", {
      label: "Annuler", run: () => guard(async () => { await restoreSub(id); await reloadEntries(); }),
    });
  }

  // ------------------------------------------------------------ habit
  const setGoalNow = (n: number | null) => guard(async () => { await setGoal(selected, n); await reloadEntries(); });
  let renaming = $state(false);
  async function renameNow(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).value;
    renaming = false;
    if (habit && v.trim() && v.trim() !== habit.name) {
      const h = habit;
      await guard(async () => { await renameHabit(h.id, v, h.icon); await reloadEntries(); });
    }
  }
  let confirmDelete = $state(false);
  async function removeHabit(h: Category) {
    confirmDelete = false;
    const d = await guard(async () => { const r = await deleteCategory(h); await reloadEntries(); return r; });
    if (d) say(`Habitude « ${h.name} » supprimée.`, "ok", { label: "Annuler", run: () => guard(async () => { await restoreCategory(d); await reloadEntries(); }) });
  }

  // New habit
  let form = $state({ name: "", subs: "", goal: "" });
  const ICONS = ["dumbbell", "footprints", "bike", "book-open", "graduation-cap", "music", "chef-hat", "droplet", "moon", "heart", "code", "coffee"] as const;
  let icon = $state<string>("dumbbell");
  async function create(e: SubmitEvent) {
    e.preventDefault();
    const name = form.name.trim();
    const id = await guard(async () => {
      const r = await createHabit(name, icon, form.subs.split(","), Number(form.goal) || null);
      await reloadEntries();
      return r;
    });
    if (id) {
      creating = false;
      selected = id;
      say(`Habitude « ${name} » créée.`, "ok");
      form = { name: "", subs: "", goal: "" };
    }
  }

  const subName = (id: string | null) => app.habitSubs.find((s) => s.id === id)?.name;
  const sourceOf = (e: RecentEntry) =>
    e.externalId?.startsWith("event:") ? { icon: "calendar" as const, label: "agenda" }
    : e.source === "ai" ? { icon: "sparkles" as const, label: "IA" }
    : { icon: "check" as const, label: "à la main" };
</script>

<section class="habits">
  <aside class="glass scrolls">
    <button class="ui-btn primary newh" onclick={() => { creating = true; confirmDelete = false; }}><Icon name="plus" size={15} /> Nouvelle habitude</button>
    <ul>
      {#each habits as h (h.id)}
        {@const c = habitCounts(entries, h.id, clock.today)}
        {@const g = app.habitGoals.get(h.id)}
        <li>
          <button class:on={h.id === selected && !creating} onclick={() => { selected = h.id; creating = false; confirmDelete = false; addingSub = false; }}>
            <CategoryIcon icon={h.icon} color={h.color} size={18} />
            <span class="hn">
              <b>{h.name}</b>
              <small>{c.today ? `${c.today} aujourd'hui` : "pas aujourd'hui"} · {c.week}{g ? `/${g}` : ""} cette semaine</small>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </aside>

  <div class="detail glass scrolls">
    {#if creating || !habit}
      <form class="create" onsubmit={create}>
        <h2>Nouvelle habitude</h2>
        <label><span>Nom</span><input bind:value={form.name} placeholder="ex. Sport, Lecture, Devoirs" /></label>
        <span class="lbl">Icône</span>
        <div class="icons">
          {#each ICONS as ic (ic)}
            <button type="button" class:on={icon === ic} onclick={() => (icon = ic)} aria-label={ic}><Icon name={ic} size={18} /></button>
          {/each}
        </div>
        <label><span>Sous-habitudes <small>(facultatif, séparées par des virgules ; tu pourras en ajouter après)</small></span><input bind:value={form.subs} placeholder="ex. Salle, Course, Natation" /></label>
        <label><span>Objectif <small>(fois par semaine, facultatif)</small></span><input bind:value={form.goal} inputmode="numeric" placeholder="ex. 3" /></label>
        <div class="row">
          {#if habits.length}<button type="button" class="ui-btn ghost" onclick={() => (creating = false)}>Annuler</button>{/if}
          <button type="submit" class="ui-btn primary" disabled={!form.name.trim()}>Créer</button>
        </div>
      </form>
    {:else}
      <header>
        <CategoryIcon icon={habit.icon} color={habit.color} size={26} />
        {#if renaming}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="rename" value={habit.name} autofocus onblur={renameNow}
            onkeydown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); if (e.key === "Escape") { e.stopPropagation(); renaming = false; } }} />
        {:else}
          <h2>{habit.name}</h2>
          <button class="ui-btn ghost icon" onclick={() => (renaming = true)} title="Renommer" aria-label="Renommer"><Icon name="pencil" size={14} /></button>
        {/if}
        <span class="grow"></span>
        <button class="ui-btn ghost sm" onclick={() => (app.quickEntry = habit.id)} title="Noter avec une durée, une distance…"><Icon name="notebook-pen" size={13} /> Avec détails</button>
      </header>

      <div class="stats">
        <div><b>{counts.today}</b><span>aujourd'hui</span></div>
        <div class:met={goal !== null && counts.week >= goal}><b>{counts.week}{goal ? ` / ${goal}` : ""}</b><span>cette semaine</span></div>
        <div><b>{counts.month}</b><span>ce mois</span></div>
        <div><b>{streak.current}</b><span>jour{streak.current > 1 ? "s" : ""} d'affilée</span></div>
      </div>
      <div class="weekrow" aria-label="Cette semaine">
        {#each week as d (d.day)}
          <span class="wd" class:done={d.n > 0} class:future={d.future} class:today={d.day === clock.today} title="{formatDay(d.day)} : {d.n}">
            {new Date(d.day + "T12:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}{#if d.n}<i>{d.n}</i>{/if}
          </span>
        {/each}
      </div>

      <h3>Aujourd'hui</h3>
      <ul class="note">
        {#each subs as s (s.id)}
          {@const n = todayOf(s.id).length}
          <li>
            {#if editingSub === s.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input class="sname-in" value={s.name} autofocus onblur={(e) => renameSubNow(s.id, e)}
                onkeydown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); if (e.key === "Escape") { e.stopPropagation(); editingSub = null; } }} />
            {:else}
              <span class="sname">{s.name}</span>
              <span class="tools">
                <button class="ui-btn ghost icon" onclick={() => (editingSub = s.id)} title="Renommer" aria-label="Renommer {s.name}"><Icon name="pencil" size={13} /></button>
                <button class="ui-btn ghost icon" onclick={() => removeSub(s.id, s.name)} title="Retirer cette sous-habitude" aria-label="Retirer {s.name}"><Icon name="trash-2" size={13} /></button>
              </span>
            {/if}
            <span class="total" title="Depuis le début">{counts.bySub.get(s.id) ?? 0} au total</span>
            <span class="count" class:zero={n === 0}>{n}</span>
            <button class="ui-btn sm minus" disabled={n === 0 || busy} onclick={() => minus(s.id, `${habit.name} › ${s.name}`)} aria-label="Retirer un {s.name} d'aujourd'hui" title="Retirer un +1 d'aujourd'hui">−1</button>
            <button class="ui-btn sm primary" disabled={busy} onclick={() => plus(s.id, `${habit.name} › ${s.name}`)} aria-label="{s.name} +1">+1</button>
          </li>
        {/each}
        {#if subs.length === 0 || todayOf("").length > 0 || (counts.bySub.get("") ?? 0) > 0}
          {@const n = todayOf("").length}
          <li class:plain={subs.length > 0}>
            <span class="sname">{subs.length ? `${habit.name}, sans précision` : habit.name}</span>
            <span class="total">{counts.bySub.get("") ?? 0} au total</span>
            <span class="count" class:zero={n === 0}>{n}</span>
            <button class="ui-btn sm minus" disabled={n === 0 || busy} onclick={() => minus("", habit.name)} title="Retirer un +1 d'aujourd'hui">−1</button>
            <button class="ui-btn sm primary" disabled={busy} onclick={() => plus(null, habit.name)}>+1</button>
          </li>
        {/if}
        <li class="add">
          {#if addingSub}
            <!-- svelte-ignore a11y_autofocus -->
            <input bind:value={newSub} autofocus placeholder="Nom de la sous-habitude (ex. Salle, Course)"
              onkeydown={(e) => { if (e.key === "Enter") addSubNow(); if (e.key === "Escape") { e.stopPropagation(); addingSub = false; } }} />
            <button class="ui-btn sm primary" onclick={addSubNow} disabled={!newSub.trim()}>Ajouter</button>
            <button class="ui-btn sm ghost" onclick={() => (addingSub = false)}>Annuler</button>
          {:else}
            <button class="addbtn" onclick={() => (addingSub = true)}><Icon name="plus" size={14} /> Ajouter une sous-habitude</button>
          {/if}
        </li>
      </ul>
      <p class="hint">
        Aussi : <code>/{habit.slug}</code>{#if subs[0]}, <code>/{slugify(subs[0].name)}</code>{/if}, ou un rendez-vous de l'agenda
        (« {subs[0]?.name ?? habit.name} 19h ») qui compte +1 une fois l'heure passée.
      </p>

      <h3>Objectif par semaine</h3>
      <span class="ui-seg" role="radiogroup" aria-label="Objectif par semaine">
        <button role="radio" aria-checked={goal === null} onclick={() => setGoalNow(null)}>Aucun</button>
        {#each [1, 2, 3, 4, 5, 7] as n (n)}
          <button role="radio" aria-checked={goal === n} onclick={() => setGoalNow(n)}>{n} fois</button>
        {/each}
      </span>

      <h3>Historique</h3>
      {#if mine.length === 0}
        <p class="hint">Rien encore.</p>
      {:else}
        <ul class="hist">
          {#each mine.slice(0, 40) as e (e.id)}
            {@const src = sourceOf(e)}
            <li>
              <span class="hd">{formatDay(toLocalDate(new Date(e.occurredAt)))} · {formatTime(new Date(e.occurredAt))}</span>
              <span class="hs">{subName(e.subId) ?? habit.name}</span>
              <span class="hx">{formatEntryData(habit, e.data)}</span>
              <span class="hsrc"><Icon name={src.icon} size={11} /> {src.label}</span>
              <button class="ui-btn ghost icon" onclick={() => removeEntry(e)} aria-label="Retirer" title="Retirer de l'historique"><Icon name="trash-2" size={13} /></button>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="danger-zone">
        {#if confirmDelete}
          <span>Supprimer « {habit.name} » ? Son historique sera masqué.</span>
          <button class="ui-btn sm danger" onclick={() => removeHabit(habit)}>Supprimer</button>
          <button class="ui-btn sm ghost" onclick={() => (confirmDelete = false)}>Non</button>
        {:else}
          <button class="ui-btn sm ghost" onclick={() => (confirmDelete = true)}><Icon name="trash-2" size={13} /> Supprimer l'habitude</button>
        {/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .habits { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: var(--sp-3); height: 100%; min-height: 0; max-width: var(--view-max); width: 100%; margin: 0 auto; }
  aside { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: var(--radius); min-height: 0; overflow: auto; }
  .newh { width: 100%; }
  aside ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  aside li button {
    width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: none; border-radius: var(--r-sm);
    background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  aside li button:hover { background: var(--surface); }
  aside li button.on { background: var(--surface-strong); }
  .hn { display: flex; flex-direction: column; min-width: 0; }
  .hn b { font-weight: 600; font-size: var(--fs-md); }
  .hn small { color: var(--text-muted); font-size: var(--fs-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .detail { min-height: 0; overflow: auto; padding: 18px 22px 24px; border-radius: var(--radius); }
  header { display: flex; align-items: center; gap: 10px; }
  h2 { margin: 0; font-size: var(--fs-xl); }
  .rename { font: 600 var(--fs-lg) var(--font); max-width: 320px; }
  .grow { flex: 1; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; }
  .stats div { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface); }
  .stats b { font-size: var(--fs-xl); font-variant-numeric: tabular-nums; }
  .stats span { font-size: var(--fs-xs); color: var(--text-muted); }
  .stats .met b { color: var(--ok); }
  .weekrow { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 10px; }
  .wd {
    position: relative; display: grid; place-items: center; height: 30px; border-radius: var(--r-sm); border: 1px solid var(--border);
    font-size: var(--fs-xs); color: var(--text-muted); text-transform: capitalize;
  }
  .wd.done { background: color-mix(in srgb, var(--ok) 20%, transparent); border-color: color-mix(in srgb, var(--ok) 55%, transparent); color: var(--text); }
  .wd.today { box-shadow: 0 0 0 1px var(--accent); }
  .wd.future { opacity: 0.45; }
  .wd i { position: absolute; top: -7px; right: -4px; min-width: 16px; padding: 0 4px; border-radius: 8px; background: var(--ok); color: #fff; font: 600 10px/16px var(--font); font-style: normal; text-align: center; }
  h3 { margin: 22px 0 8px; font-size: var(--fs-md); }
  .note, .hist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .note li { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 8px 6px 14px; border-radius: var(--r-md); background: var(--surface); }
  .note li.plain { background: none; border: 1px dashed var(--border); }
  .sname { font-weight: 600; font-size: var(--fs-md); }
  .plain .sname { font-weight: 500; color: var(--text-2); }
  .sname-in { max-width: 240px; }
  .tools { display: flex; gap: 2px; opacity: 0; transition: opacity var(--dur-1); }
  .note li:hover .tools, .tools:focus-within { opacity: 1; }
  .total { margin-left: auto; font-size: var(--fs-xs); color: var(--text-muted); }
  .count { min-width: 30px; text-align: center; font: 700 var(--fs-lg) var(--font); font-variant-numeric: tabular-nums; }
  .count.zero { color: var(--text-muted); font-weight: 500; }
  .minus { min-width: 40px; }
  .note .ui-btn.primary { min-width: 48px; }
  .note li.add { background: none; padding-left: 0; }
  .addbtn {
    display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: var(--r-md); border: 1px dashed var(--border);
    background: none; color: var(--text-2); font: 500 var(--fs-sm) var(--font); cursor: pointer;
  }
  .addbtn:hover { color: var(--text); border-color: var(--accent); }
  input {
    flex: 1; min-width: 0; padding: 8px 10px; border-radius: var(--r-sm); border: 1px solid var(--border);
    background: var(--surface); color: var(--text); font: inherit; outline: none;
  }
  input:focus { border-color: var(--accent); }
  .hint { margin: 8px 0 0; font-size: var(--fs-xs); color: var(--text-muted); line-height: 1.5; }
  .hint code { font-family: var(--mono); color: var(--text-2); }
  .hist li { display: grid; grid-template-columns: 160px 130px 1fr auto auto; align-items: center; gap: 10px; padding: 5px 6px 5px 10px; border-radius: var(--r-sm); font-size: var(--fs-sm); }
  .hist li:hover { background: var(--surface); }
  .hd { color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  .hs { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hx { color: var(--text-2); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hsrc { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-2xs); color: var(--text-muted); }
  .danger-zone { display: flex; align-items: center; gap: 8px; margin-top: 24px; padding-top: 12px; border-top: 1px solid var(--border); font-size: var(--fs-sm); }
  .create { display: flex; flex-direction: column; gap: 12px; max-width: 520px; }
  .create label { display: flex; flex-direction: column; gap: 4px; }
  .create label span, .lbl { font-size: var(--fs-sm); color: var(--text-2); }
  .create small { color: var(--text-muted); font-size: var(--fs-xs); }
  .icons { display: flex; flex-wrap: wrap; gap: 6px; }
  .icons button { display: grid; place-items: center; width: 38px; height: 38px; border-radius: var(--r-sm); border: 1px solid var(--border); background: none; color: var(--text-2); cursor: pointer; }
  .icons button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
  .row { display: flex; justify-content: flex-end; gap: 8px; }
  @media (max-width: 900px) {
    .habits { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
    aside { max-height: 200px; }
  }
</style>
