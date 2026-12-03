<script lang="ts">
  import Icon from "../Icon.svelte";
  import { app, done, guard } from "../../lib/app.svelte";
  import { getJournalDay, saveJournal } from "../../lib/db/journal";
  import { clock } from "../../lib/now.svelte";
  import { ENERGY_LABELS, type JournalDay } from "../../lib/journal/journal";

  // Today's journal: the intention (morning), the energy 1 to 5 and a win
  // (evening). "Mon journal" shows the past days and what goes with good ones.
  let day = $state<JournalDay | null>(null);
  $effect(() => {
    void app.journalVersion;
    const t = clock.today;
    guard(() => getJournalDay(t)).then((d) => { if (d) day = d; });
  });
  const evening = $derived(clock.now.getHours() >= 16);

  async function save(change: Partial<Omit<JournalDay, "day">>) {
    if (!day) return;
    day = { ...day, ...change };
    if (await done(() => saveJournal(day!.day, change))) app.journalVersion++;
  }
</script>

{#if day}
  <div class="j">
    <label class="f"><span>Mon intention du jour</span>
      <input value={day.intention} placeholder="Ce qui compte aujourd'hui, en une ligne" onblur={(e) => { if (e.currentTarget.value !== day!.intention) save({ intention: e.currentTarget.value }); }}
        onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </label>
    <div class="f"><span>Énergie {#if day.energy}<b>· {ENERGY_LABELS[day.energy]}</b>{:else if !evening}<small>(plutôt ce soir)</small>{/if}</span>
      <div class="energy" role="radiogroup" aria-label="Énergie du jour">
        {#each [1, 2, 3, 4, 5] as n (n)}
          <button type="button" role="radio" aria-checked={day.energy === n} class:on={day.energy !== null && n <= day.energy} title={ENERGY_LABELS[n]}
            onclick={() => save({ energy: day!.energy === n ? null : n })}>{n}</button>
        {/each}
      </div>
    </div>
    <label class="f"><span>Une victoire</span>
      <input value={day.win} placeholder={evening ? "Ce qui a marché aujourd'hui" : "Ce soir : ce qui a marché"} onblur={(e) => { if (e.currentTarget.value !== day!.win) save({ win: e.currentTarget.value }); }}
        onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </label>
    <button type="button" class="more" onclick={() => (app.journalOpen = true)}><Icon name="book-open" size={12} /> Mon journal</button>
  </div>
{/if}

<style>
  .j { display: flex; flex-direction: column; gap: 8px; }
  .f { display: flex; flex-direction: column; gap: 4px; font-size: var(--fs-xs); color: var(--text-muted); }
  .f b { color: var(--text-2); font-weight: 600; }
  .f small { opacity: 0.8; }
  input { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; }
  input:focus { border-color: var(--accent); }
  .energy { display: flex; gap: 4px; }
  .energy button { flex: 1; height: 28px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font: 600 var(--fs-xs) var(--font); cursor: pointer; }
  .energy button.on { background: color-mix(in srgb, var(--accent) 70%, transparent); color: var(--on-accent); border-color: var(--accent); }
  .more { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; padding: 2px 0; border: none; background: none; color: var(--text-muted); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .more:hover { color: var(--accent); }
</style>
