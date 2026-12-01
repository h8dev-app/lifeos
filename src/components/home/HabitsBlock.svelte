<script lang="ts">
  import CategoryIcon from "../CategoryIcon.svelte";
  import Icon from "../Icon.svelte";
  import { app, guard, reloadEntries, say } from "../../lib/app.svelte";
  import { addEntry, deleteEntry, listEntriesBetween } from "../../lib/db/entries";
  import { formatEntryData } from "../../lib/format";
  import { clock } from "../../lib/now.svelte";
  import type { RecentEntry } from "../../lib/db/entries";

  // Today's habits in one click: a click logs it (with "Annuler"), the small
  // pen adds details (distance, time…).
  let todays = $state<RecentEntry[]>([]);
  $effect(() => {
    void app.recent;
    const [y, m, d] = clock.today.split("-").map(Number);
    const from = new Date(y, m - 1, d).toISOString();
    guard(() => listEntriesBetween(from, new Date(y, m - 1, d + 1).toISOString())).then((l) => (todays = l ?? []));
  });
  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  const doneCount = $derived(habits.filter((h) => todays.some((e) => e.categoryId === h.id)).length);

  async function log(id: string, name: string) {
    const entryId = await guard(async () => {
      const eid = await addEntry(id, {});
      await reloadEntries();
      return eid;
    });
    if (entryId) {
      say(`${name} noté pour aujourd'hui.`, "ok", {
        label: "Annuler",
        run: async () => { await guard(async () => { await deleteEntry(entryId); await reloadEntries(); }); },
      });
    }
  }
</script>

{#if habits.length === 0}
  <p class="ui-empty"><b>Aucune habitude</b>Crée-en une : <code>/cat lecture</code></p>
{:else}
  <p class="sum">{doneCount} / {habits.length} aujourd'hui</p>
  <div class="grid">
    {#each habits as h (h.id)}
      {@const last = todays.find((e) => e.categoryId === h.id)}
      <div class="habit" class:done={!!last}>
        <button class="main" onclick={() => log(h.id, h.name)} title={last ? "Noter encore une fois" : `Noter ${h.name} pour aujourd'hui`}>
          <CategoryIcon icon={h.icon} color={last ? "var(--ok)" : h.color} size={18} />
          <span class="name">{h.name}</span>
          <small>{last ? formatEntryData(h, last.data) || "fait" : "à faire"}</small>
        </button>
        <button class="more" onclick={() => (app.quickEntry = h.id)} aria-label="Détails pour {h.name}" title="Avec des détails"><Icon name="pencil" size={12} /></button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .sum { margin: -4px 0 8px; font-size: var(--fs-xs); color: var(--text-muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
  .habit { position: relative; }
  .main {
    width: 100%; display: grid; justify-items: center; gap: 2px; padding: 10px 4px 8px; border-radius: var(--r-md);
    border: 1px solid var(--border); background: none; color: var(--text-2); font: 500 var(--fs-xs) var(--font); cursor: pointer;
    transition: border-color var(--dur-2), background-color var(--dur-2);
  }
  .main:hover { border-color: color-mix(in srgb, var(--text) 25%, transparent); }
  .done .main { border-color: color-mix(in srgb, var(--ok) 55%, transparent); background: color-mix(in srgb, var(--ok) 12%, transparent); color: var(--text); }
  .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { max-width: 100%; color: var(--text-muted); font-size: var(--fs-2xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .more {
    position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 20px; height: 20px; padding: 0;
    border: none; border-radius: 6px; background: none; color: var(--text-muted); cursor: pointer; opacity: 0;
  }
  .habit:hover .more, .more:focus-visible { opacity: 1; }
  .more:hover { color: var(--text); background: var(--surface); }
  code { font-family: var(--mono); }
  @container (max-height: 190px) {
    .main { padding: 6px 4px; }
    small { display: none; }
    .sum { margin-bottom: 4px; }
  }
</style>
