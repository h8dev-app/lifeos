<script lang="ts">
  import CategoryIcon from "../CategoryIcon.svelte";
  import Icon from "../Icon.svelte";
  import { app, guard, reloadEntries, say } from "../../lib/app.svelte";
  import { deleteEntry, listEntriesBetween, restoreEntry, type RecentEntry } from "../../lib/db/entries";
  import { checkIn, listCheckins } from "../../lib/db/habits";
  import { habitCounts, weekStart } from "../../lib/habits/habits";
  import { clock } from "../../lib/now.svelte";

  // Today's habits. The box: done today or not (a click on a done habit
  // takes today's last +1 back). The small pills: +1 for a sub-habit
  // (Salle, Course…). Every click offers "Annuler". "Gérer" opens the panel.
  let todays = $state<RecentEntry[]>([]);
  let weekEntries = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    const [y, m, d] = clock.today.split("-").map(Number);
    guard(() => listEntriesBetween(new Date(y, m - 1, d).toISOString(), new Date(y, m - 1, d + 1).toISOString())).then((l) => (todays = l ?? []));
    const [wy, wm, wd] = weekStart(clock.today).split("-").map(Number);
    guard(() => listCheckins(new Date(wy, wm - 1, wd).toISOString())).then((l) => (weekEntries = l ?? []));
  });
  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  const ofHabit = (id: string) => todays.filter((e) => e.categoryId === id);
  const doneCount = $derived(habits.filter((h) => ofHabit(h.id).length).length);
  let busy = $state(false);

  async function plusOne(habitId: string, subId: string | null, label: string) {
    if (busy) return;
    busy = true;
    const id = await guard(async () => { const r = await checkIn(habitId, subId); await reloadEntries(); return r; });
    busy = false;
    if (id) say(`${label} +1`, "ok", { label: "Annuler", run: () => guard(async () => { await deleteEntry(id); await reloadEntries(); }) });
  }

  async function toggle(habitId: string, name: string) {
    const list = ofHabit(habitId);
    if (list.length === 0) return plusOne(habitId, null, name);
    if (busy) return;
    busy = true;
    const last = list[list.length - 1];
    const ok = await guard(async () => { await deleteEntry(last.id); await reloadEntries(); return true; });
    busy = false;
    if (ok) say(`${name} : un +1 d'aujourd'hui retiré.`, "info", { label: "Annuler", run: () => guard(async () => { await restoreEntry(last.id); await reloadEntries(); }) });
  }
</script>

{#if habits.length === 0}
  <div class="ui-empty">
    <b>Aucune habitude</b>
    Sport, lecture, devoirs… avec des sous-habitudes (Salle, Course).
    <button class="ui-btn sm primary" onclick={() => (app.habitPanel = "")}><Icon name="plus" size={13} /> Créer une habitude</button>
  </div>
{:else}
  <div class="top">
    <span class="sum">{doneCount} / {habits.length} aujourd'hui</span>
    <button class="manage" onclick={() => (app.habitPanel = "")}>Gérer</button>
  </div>
  <ul class="list">
    {#each habits as h (h.id)}
      {@const list = ofHabit(h.id)}
      {@const w = habitCounts(weekEntries, h.id, clock.today).week}
      {@const goal = app.habitGoals.get(h.id)}
      {@const subs = app.habitSubs.filter((s) => s.habitId === h.id)}
      <li class:done={list.length > 0}>
        <div class="row">
          <button class="check" role="checkbox" aria-checked={list.length > 0} disabled={busy}
            onclick={() => toggle(h.id, h.name)}
            title={list.length ? "Fait aujourd'hui : cliquer pour retirer le dernier +1" : `${h.name} +1 pour aujourd'hui`}>
            <span class="mark" aria-hidden="true">{#if list.length}<Icon name="check" size={11} />{/if}</span>
            <CategoryIcon icon={h.icon} color={list.length ? "var(--ok)" : h.color} size={16} />
            <span class="name">{h.name}{#if list.length > 1} <span class="times">×{list.length}</span>{/if}</span>
          </button>
          <button class="week" class:met={goal && w >= goal} onclick={() => (app.habitPanel = h.id)} title="Cette semaine{goal ? ` (objectif ${goal})` : ''} : détails">
            {w}{goal ? `/${goal}` : ""} <small>sem.</small>
          </button>
        </div>
        {#if subs.length}
          <div class="subs">
            {#each subs as s (s.id)}
              {@const n = list.filter((e) => e.subId === s.id).length}
              <button class="pill" class:on={n > 0} disabled={busy} onclick={() => plusOne(h.id, s.id, `${h.name} › ${s.name}`)} title="{s.name} +1">
                {s.name}{#if n} <b>{n}</b>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .top { display: flex; align-items: baseline; justify-content: space-between; margin: -4px 0 8px; }
  .sum { font-size: var(--fs-xs); color: var(--text-muted); }
  .manage { padding: 0; border: none; background: none; color: var(--accent); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: flex; flex-direction: column; gap: 4px; }
  .row { display: flex; align-items: center; gap: 6px; }
  .check {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; min-height: 34px; padding: 4px 10px; border-radius: var(--r-sm);
    border: 1px solid var(--border); background: none; color: var(--text); font: 500 var(--fs-sm) var(--font); text-align: left; cursor: pointer;
    transition: border-color var(--dur-2), background-color var(--dur-2);
  }
  .check:hover { border-color: color-mix(in srgb, var(--text) 25%, transparent); }
  .check:disabled, .pill:disabled { cursor: progress; }
  .done .check { border-color: color-mix(in srgb, var(--ok) 50%, transparent); background: color-mix(in srgb, var(--ok) 11%, transparent); }
  .mark { flex: none; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 5px; border: 1.5px solid color-mix(in srgb, var(--text) 30%, transparent); }
  .done .mark { background: var(--ok); border-color: var(--ok); color: #fff; }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .times { color: var(--text-muted); font-size: var(--fs-xs); }
  .week {
    flex: none; min-width: 58px; padding: 4px 8px; border: 1px solid transparent; border-radius: var(--r-sm); background: none;
    color: var(--text-2); font: 600 var(--fs-sm) var(--font); font-variant-numeric: tabular-nums; cursor: pointer; text-align: right;
  }
  .week small { font-weight: 400; color: var(--text-muted); font-size: var(--fs-2xs); }
  .week:hover { border-color: var(--border); background: var(--surface); }
  .week.met { color: var(--ok); }
  .subs { display: flex; flex-wrap: wrap; gap: 4px; padding-left: 26px; }
  .pill {
    padding: 2px 9px; border-radius: var(--r-pill); border: 1px solid var(--border); background: none; color: var(--text-2);
    font: 500 var(--fs-xs) var(--font); cursor: pointer;
  }
  .pill:hover { border-color: var(--accent); color: var(--text); }
  .pill.on { border-color: color-mix(in srgb, var(--ok) 50%, transparent); color: var(--text); }
  .pill b { color: var(--ok); }
</style>
