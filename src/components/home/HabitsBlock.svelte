<script lang="ts">
  import CategoryIcon from "../CategoryIcon.svelte";
  import Icon from "../Icon.svelte";
  import { app, guard, reloadEntries, say } from "../../lib/app.svelte";
  import { deleteEntry, listEntriesBetween, type RecentEntry } from "../../lib/db/entries";
  import { checkIn } from "../../lib/db/habits";
  import { clock } from "../../lib/now.svelte";

  // Today's habits. A click on a habit: +1 if it has no sub-habits,
  // otherwise its sub-habits unfold and a click on one gives it +1. Each
  // row shows today's count; "−1" takes the last one back.
  let todays = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    const [y, m, d] = clock.today.split("-").map(Number);
    guard(() => listEntriesBetween(new Date(y, m - 1, d).toISOString(), new Date(y, m - 1, d + 1).toISOString())).then((l) => (todays = l ?? []));
  });
  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  let open = $state<string | null>(null);
  let busy = $state(false);

  const countOf = (habitId: string, subId?: string) =>
    todays.filter((e) => e.categoryId === habitId && (subId === undefined || (e.subId ?? "") === subId)).length;

  async function plus(habitId: string, subId: string | null, label: string) {
    if (busy) return;
    busy = true;
    await guard(async () => { await checkIn(habitId, subId); await reloadEntries(); });
    busy = false;
    say(`${label} +1`, "ok");
  }
  async function minus(habitId: string, subId: string, label: string) {
    const list = todays.filter((e) => e.categoryId === habitId && (e.subId ?? "") === subId);
    const last = list[list.length - 1];
    if (busy || !last) return;
    busy = true;
    await guard(async () => { await deleteEntry(last.id); await reloadEntries(); });
    busy = false;
    say(`${label} −1`, "info");
  }

  function clickHabit(id: string, name: string, el: HTMLElement) {
    const hasSubs = app.habitSubs.some((s) => s.habitId === id);
    if (!hasSubs) { plus(id, null, name); return; }
    open = open === id ? null : id;
    // The unfolded sub-habits stay in sight in a short block.
    if (open) queueMicrotask(() => el.closest("li")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }
  function openTab(id?: string) {
    if (id) app.openHabitId = id;
    app.view = "habits";
  }
</script>

{#if habits.length === 0}
  <div class="ui-empty">
    <b>Aucune habitude</b>
    Sport, lecture, devoirs… avec des sous-habitudes (Salle, Course).
    <button class="ui-btn sm primary" onclick={() => openTab()}><Icon name="plus" size={13} /> Créer une habitude</button>
  </div>
{:else}
  <ul class="list">
    {#each habits as h (h.id)}
      {@const subs = app.habitSubs.filter((s) => s.habitId === h.id)}
      {@const n = countOf(h.id)}
      <li class:unfolded={open === h.id}>
        <div class="row">
          <button class="main" disabled={busy && !subs.length} onclick={(e) => clickHabit(h.id, h.name, e.currentTarget)}
            aria-expanded={subs.length ? open === h.id : undefined}
            title={subs.length ? "Choisir : " + subs.map((s) => s.name).join(", ") : `${h.name} +1`}>
            <CategoryIcon icon={h.icon} color={h.color} size={16} />
            <span class="name">{h.name}</span>
            {#if subs.length}
              <Icon name={open === h.id ? "chevron-down" : "chevron-right"} size={14} />
            {:else}
              <span class="plus">+1</span>
            {/if}
          </button>
          <span class="count" class:zero={n === 0} title="Aujourd'hui">{n}</span>
          {#if !subs.length}
            <button class="minus" disabled={n === 0 || busy} onclick={() => minus(h.id, "", h.name)} title="Retirer un +1 d'aujourd'hui" aria-label="{h.name} −1">−1</button>
          {/if}
        </div>
        {#if open === h.id}
          <ul class="subs">
            {#each subs as s (s.id)}
              {@const sn = countOf(h.id, s.id)}
              <li class="row">
                <button class="main sub" disabled={busy} onclick={() => plus(h.id, s.id, `${h.name} › ${s.name}`)} title="{s.name} +1">
                  <span class="name">{s.name}</span>
                  <span class="plus">+1</span>
                </button>
                <span class="count" class:zero={sn === 0}>{sn}</span>
                <button class="minus" disabled={sn === 0 || busy} onclick={() => minus(h.id, s.id, `${h.name} › ${s.name}`)} title="Retirer un +1 d'aujourd'hui" aria-label="{s.name} −1">−1</button>
              </li>
            {/each}
            {#if countOf(h.id, "") > 0}
              <li class="row">
                <span class="main sub other"><span class="name">sans précision</span></span>
                <span class="count">{countOf(h.id, "")}</span>
                <button class="minus" disabled={busy} onclick={() => minus(h.id, "", h.name)} title="Retirer un +1 d'aujourd'hui">−1</button>
              </li>
            {/if}
            <li><button class="more" onclick={() => openTab(h.id)}><Icon name="plus" size={12} /> Ajouter une sous-habitude…</button></li>
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
  <button class="more all" onclick={() => openTab()}>Tout voir dans Habitudes</button>
{/if}

<style>
  .list, .subs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .subs { margin: 4px 0 4px 18px; padding-left: 10px; border-left: 2px solid var(--border); }
  .row { display: flex; align-items: center; gap: 6px; }
  .main {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; min-height: 34px; padding: 4px 10px; border-radius: var(--r-sm);
    border: 1px solid var(--border); background: none; color: var(--text); font: 500 var(--fs-sm) var(--font); text-align: left; cursor: pointer;
    transition: border-color var(--dur-2), background-color var(--dur-2);
  }
  .main:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-faint); }
  .unfolded > .row .main { border-color: color-mix(in srgb, var(--accent) 50%, transparent); }
  .main.sub { min-height: 30px; }
  .main.other { cursor: default; color: var(--text-muted); font-style: italic; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .plus { font: 600 var(--fs-xs) var(--font); color: var(--accent); opacity: 0.7; }
  .main:hover .plus { opacity: 1; }
  .count { min-width: 22px; text-align: center; font: 700 var(--fs-md) var(--font); font-variant-numeric: tabular-nums; }
  .count.zero { color: var(--text-muted); font-weight: 500; }
  .minus {
    min-width: 34px; height: 28px; padding: 0 6px; border-radius: var(--r-sm); border: 1px solid var(--border); background: none;
    color: var(--text-2); font: 600 var(--fs-xs) var(--font); cursor: pointer;
  }
  .minus:hover:not(:disabled) { border-color: var(--error); color: var(--error); }
  .minus:disabled { opacity: 0.3; cursor: default; }
  .more { padding: 4px 2px; border: none; background: none; color: var(--text-muted); font: var(--fs-xs) var(--font); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
  .more:hover { color: var(--accent); }
  .all { margin-top: 6px; }
</style>
