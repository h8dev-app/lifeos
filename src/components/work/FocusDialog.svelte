<script lang="ts">
  import Icon from "../Icon.svelte";
  import LinkPicker from "../links/LinkPicker.svelte";
  import { done } from "../../lib/app.svelte";
  import { portal } from "../../lib/ui/portal";
  import { focusOnMount } from "../../lib/ui/focus";
  import { linkIndex } from "../../lib/links/index";
  import { KINDS, type LinkItem } from "../../lib/links/links";
  import { focus, startFocus } from "../../lib/work/focus.svelte";
  import { DURATIONS } from "../../lib/work/sessions";

  // Start a work session: on what (a project, a client, a goal, a task, or
  // just a few words), how long, quiet notifications, music.
  let { start = null, onclose }: { start?: { item?: LinkItem | null; label?: string; minutes?: number } | null; onclose: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let item = $state<LinkItem | null>(start?.item ?? null);
  // svelte-ignore state_referenced_locally
  let label = $state(start?.label ?? "");
  // svelte-ignore state_referenced_locally
  let minutes = $state(start?.minutes ?? 50);
  let quiet = $state(true);
  let music = $state(false);
  let items = $state<LinkItem[]>([]);
  let picking = $state<DOMRect | null>(null);

  async function pick(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    items = await linkIndex();
    picking = r;
  }
  async function go() {
    if (await done(() => startFocus({ item, label, minutes, quiet, music }))) onclose();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && !picking) { e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="fd-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <h2 id="fd-title">Séance de travail</h2>
    <form onsubmit={(e) => { e.preventDefault(); go(); }}>
      <span class="label">Sur quoi ?</span>
      <div class="what">
        {#if item}
          <span class="chip"><Icon name={KINDS[item.kind].icon} size={13} /> {item.title} <small>{KINDS[item.kind].label}</small>
            <button type="button" onclick={() => (item = null)} aria-label="Retirer"><Icon name="x" size={11} /></button></span>
        {:else}
          <input bind:value={label} use:focusOnMount placeholder="Quelques mots (Compta, Maquette Dupont…)" />
          <button type="button" class="ui-btn sm" onclick={pick}><Icon name="link" size={13} /> Projet, client, objectif…</button>
        {/if}
      </div>
      <span class="label">Durée</span>
      <div class="ui-seg" role="radiogroup" aria-label="Durée">
        {#each DURATIONS as d (d)}
          <button type="button" role="radio" aria-checked={minutes === d} onclick={() => (minutes = d)}>{d ? `${d} min` : "Libre"}</button>
        {/each}
      </div>
      <label class="chk"><input type="checkbox" bind:checked={quiet} /> Mettre les notifications en pause (elles arrivent à la fin)</label>
      <label class="chk"><input type="checkbox" bind:checked={music} /> Lancer la musique (Spotify, Deezer…), en pause à la fin</label>
      <div class="actions">
        <span class="grow"></span>
        <button type="button" class="ui-btn" onclick={onclose}>Annuler</button>
        <button type="submit" class="ui-btn primary" disabled={!!focus.running}><Icon name="play" size={14} /> Démarrer</button>
      </div>
    </form>
  </div>
</div>

{#if picking}
  <LinkPicker {items} exclude={new Set()} only={["project", "row", "goal", "task", "table"]} anchor={picking}
    onclose={() => (picking = null)} onpick={(i) => { picking = null; item = i; }} />
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 10vh; }
  .dialog { width: min(520px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; }
  h2 { margin: 0 0 10px; font-size: var(--fs-lg); }
  form { display: flex; flex-direction: column; gap: 8px; }
  .label { font-size: var(--fs-xs); color: var(--text-muted); margin-top: 4px; }
  .what { display: flex; gap: 6px; align-items: center; }
  .what input { flex: 1; min-width: 0; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; outline: none; }
  .what input:focus { border-color: var(--accent); }
  .chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 5px 5px 11px; border-radius: var(--r-pill); border: 1px solid var(--accent); }
  .chip small { color: var(--text-muted); font-size: var(--fs-2xs); }
  .chip button { display: grid; place-items: center; padding: 2px; border: none; background: none; color: var(--text-muted); cursor: pointer; }
  .chk { display: flex; gap: 8px; align-items: center; font-size: var(--fs-sm); color: var(--text-2); cursor: pointer; }
  .chk input { accent-color: var(--accent); }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .grow { flex: 1; }
</style>
