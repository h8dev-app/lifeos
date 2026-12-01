<script lang="ts">
  import CategoryIcon from "../CategoryIcon.svelte";
  import Icon from "../Icon.svelte";
  import { app, guard, reloadEntries, say } from "../../lib/app.svelte";
  import { addEntry, deleteEntry, listEntriesBetween, restoreEntry, type RecentEntry } from "../../lib/db/entries";
  import { formatEntryData } from "../../lib/format";
  import { clock } from "../../lib/now.svelte";

  // Today's habits, like check boxes: a click notes it for today, a click on
  // a done habit takes it back (both with "Annuler"). The + notes it again,
  // with details (distance, time…).
  let todays = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    const [y, m, d] = clock.today.split("-").map(Number);
    const from = new Date(y, m - 1, d).toISOString();
    guard(() => listEntriesBetween(from, new Date(y, m - 1, d + 1).toISOString())).then((l) => (todays = l ?? []));
  });
  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  const ofHabit = (id: string) => todays.filter((e) => e.categoryId === id);
  const doneCount = $derived(habits.filter((h) => ofHabit(h.id).length).length);
  let busy = $state<string | null>(null);

  async function toggle(id: string, name: string) {
    if (busy) return;
    busy = id;
    const list = ofHabit(id);
    if (list.length === 0) {
      const entryId = await guard(async () => { const eid = await addEntry(id, {}); await reloadEntries(); return eid; });
      if (entryId) {
        say(`${name} : fait aujourd'hui.`, "ok", {
          label: "Annuler", run: () => guard(async () => { await deleteEntry(entryId); await reloadEntries(); }),
        });
      }
    } else {
      // The latest one of today goes (a mistaken click is undone at once).
      const last = list[list.length - 1];
      const ok = await guard(async () => { await deleteEntry(last.id); await reloadEntries(); return true; });
      if (ok) {
        say(`${name} : retiré d'aujourd'hui.`, "info", {
          label: "Annuler", run: () => guard(async () => { await restoreEntry(last.id); await reloadEntries(); }),
        });
      }
    }
    busy = null;
  }
</script>

{#if habits.length === 0}
  <p class="ui-empty"><b>Aucune habitude</b>Crée-en une : <code>/cat lecture</code></p>
{:else}
  <p class="sum">{doneCount} / {habits.length} faites aujourd'hui</p>
  <ul class="list">
    {#each habits as h (h.id)}
      {@const list = ofHabit(h.id)}
      {@const last = list[list.length - 1]}
      <li class:done={list.length > 0}>
        <button class="main" role="checkbox" aria-checked={list.length > 0} disabled={busy === h.id}
          onclick={() => toggle(h.id, h.name)}
          title={list.length ? "Fait aujourd'hui : cliquer pour le retirer" : `Noter ${h.name} pour aujourd'hui`}>
          <span class="mark" aria-hidden="true">{#if list.length}<Icon name="check" size={11} />{/if}</span>
          <CategoryIcon icon={h.icon} color={list.length ? "var(--ok)" : h.color} size={16} />
          <span class="name">{h.name}{#if list.length > 1} <span class="times">×{list.length}</span>{/if}</span>
          <small>{last ? formatEntryData(h, last.data) || "fait" : ""}</small>
        </button>
        <button class="more" onclick={() => (app.quickEntry = h.id)} aria-label="Noter {h.name} avec des détails" title="Avec des détails (ou une fois de plus)"><Icon name="plus" size={13} /></button>
      </li>
    {/each}
  </ul>
  <p class="help">Clic : fait / pas fait aujourd'hui · <Icon name="plus" size={10} /> : avec des détails</p>
{/if}

<style>
  .sum { margin: -4px 0 6px; font-size: var(--fs-xs); color: var(--text-muted); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  li { display: flex; align-items: center; gap: 4px; }
  .main {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; min-height: 34px; padding: 4px 10px; border-radius: var(--r-sm);
    border: 1px solid var(--border); background: none; color: var(--text); font: 500 var(--fs-sm) var(--font); text-align: left; cursor: pointer;
    transition: border-color var(--dur-2), background-color var(--dur-2);
  }
  .main:hover { border-color: color-mix(in srgb, var(--text) 25%, transparent); }
  .main:disabled { cursor: progress; }
  .done .main { border-color: color-mix(in srgb, var(--ok) 50%, transparent); background: color-mix(in srgb, var(--ok) 11%, transparent); }
  .mark {
    flex: none; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 5px;
    border: 1.5px solid color-mix(in srgb, var(--text) 30%, transparent);
  }
  .done .mark { background: var(--ok); border-color: var(--ok); color: #fff; }
  .name { flex: none; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .times { color: var(--text-muted); font-size: var(--fs-xs); }
  small { flex: 1; min-width: 0; text-align: right; color: var(--text-muted); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .more {
    flex: none; display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
    border: 1px solid transparent; border-radius: var(--r-sm); background: none; color: var(--text-muted); cursor: pointer;
  }
  .more:hover { color: var(--text); border-color: var(--border); background: var(--surface); }
  .help { margin: 8px 0 0; font-size: var(--fs-2xs); color: var(--text-muted); display: flex; align-items: center; gap: 4px; }
  code { font-family: var(--mono); }
  @container (max-height: 210px) {
    .help { display: none; }
    .main { min-height: 30px; }
  }
</style>
