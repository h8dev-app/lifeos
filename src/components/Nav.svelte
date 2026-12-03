<script lang="ts">
  import { onMount } from "svelte";
  import { app } from "../lib/app.svelte";
  import Icon from "./Icon.svelte";
  import { ALL_TABS, parseTabs } from "../lib/ui/tabs";
  import { clock, useClock } from "../lib/now.svelte";
  import { formatTime } from "../lib/clock";
  import { focus } from "../lib/work/focus.svelte";
  import FocusPill from "./work/FocusPill.svelte";

  // Top bar: the tabs on the left (holding Ctrl shows their Ctrl+N key), the
  // Ctrl+K palette button and the time on the right.
  const TABS = $derived(parseTabs(app.settings.tabs).map((v) => ALL_TABS.find((t) => t.view === v)!));

  // Sliding pill under the active tab: measured from the button itself.
  let buttons: HTMLButtonElement[] = $state([]);
  let pill = $state({ left: 0, width: 0 });
  let ready = $state(false); // no slide on the first placement

  function measure() {
    const b = buttons[TABS.findIndex((t) => t.view === app.view)];
    if (b) pill = { left: b.offsetLeft, width: b.offsetWidth };
  }

  $effect(() => {
    void app.view;
    void TABS;
    queueMicrotask(measure);
    if (!ready) requestAnimationFrame(() => (ready = true));
  });

  onMount(() => useClock());
  const day = $derived(clock.now.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }));
</script>

<svelte:window onresize={measure} />

<div class="top">
  <nav class="glass" aria-label="Vues">
    <span class="pill" class:ready style:transform="translateX({pill.left}px)" style:width="{pill.width}px"></span>
    {#each TABS as tab, i (tab.view)}
      <button bind:this={buttons[i]} class:active={app.view === tab.view} aria-current={app.view === tab.view ? "page" : undefined}
        onclick={() => (app.view = tab.view)} title="{tab.label} (Ctrl+{i + 1})">
        <Icon name={tab.icon} size={15} />
        <span class="label">{tab.label}</span>
        {#if i < 9}<span class="key" class:on={app.showKeys} aria-hidden="true">{i + 1}</span>{/if}
      </button>
    {/each}
  </nav>
  <span class="grow"></span>
  <button class="search glass" onclick={() => app.paletteRequest++} title="Chercher, aller à, créer (Ctrl+K)">
    <Icon name="search" size={15} />
    <span class="slabel">Chercher, aller à, créer…</span>
    <span class="ui-kbd">Ctrl K</span>
  </button>
  {#if focus.running}
    <FocusPill />
  {:else}
    <span class="now"><b>{formatTime(clock.now)}</b><span class="day"> · {day}</span></span>
  {/if}
</div>

<style>
  .top { display: flex; align-items: center; gap: var(--sp-3); margin: 0 0 var(--sp-3); flex-shrink: 0; }
  .grow { flex: 1; }
  nav {
    position: relative; display: flex; gap: 2px; padding: 3px; border-radius: var(--r-pill);
  }
  .pill {
    position: absolute; top: 3px; bottom: 3px; left: 0; border-radius: var(--r-pill);
    background: color-mix(in srgb, var(--accent) 20%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .pill.ready { transition: transform 320ms var(--ease-spring), width 320ms var(--ease-spring); }
  nav button {
    position: relative; display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px;
    background: none; border: none; border-radius: var(--r-pill);
    color: var(--text-2); cursor: pointer; font: 500 var(--fs-sm) var(--font);
    transition: color var(--dur-2) ease;
  }
  nav button:hover { color: var(--text); }
  nav .active { color: var(--text); }
  nav .active :global(.icon) { color: var(--accent); }
  .key {
    position: absolute; top: -6px; right: -2px; padding: 0 4px; border-radius: 5px; line-height: 15px;
    font: 600 10px var(--mono); background: var(--accent); color: var(--on-accent);
    opacity: 0; transform: scale(0.8); pointer-events: none;
    transition: opacity var(--dur-2), transform var(--dur-2) var(--ease-spring);
  }
  .key.on { opacity: 1; transform: none; }
  .search {
    display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 6px 0 12px; border-radius: var(--r-pill);
    color: var(--text-muted); font: var(--fs-sm) var(--font); cursor: pointer; width: 280px;
  }
  .search:hover { color: var(--text-2); }
  .search .ui-kbd { margin-left: auto; }
  .slabel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .now { font: 500 var(--fs-sm) var(--font); color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; text-shadow: var(--loose-shadow); }
  .now b { color: var(--text); font-weight: 600; }
  /* Small screens: the search keeps its icon and key, the date goes. */
  @media (max-width: 1440px) {
    .search { width: auto; }
    .slabel { display: none; }
  }
  /* 11 tabs on a 1280 px screen: tighter tabs, the time without the day. */
  @media (max-width: 1340px) {
    nav button { padding: 0 9px; gap: 5px; }
    .day { display: none; }
  }
  @media (max-width: 1180px) {
    .now { display: none; }
    nav button { padding: 0 10px; }
  }
</style>
