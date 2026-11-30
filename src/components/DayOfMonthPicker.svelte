<script lang="ts">
  import Icon from "./Icon.svelte";
  import { portal } from "../lib/ui/portal";

  // Day of the month (1-31) picked on a small calendar grid.
  let { value = $bindable(1), label }: { value?: number; label: string } = $props();

  let open = $state(false);
  let root: HTMLDivElement;
  let pop: HTMLDivElement | undefined = $state();
  let place = $state({ top: 0, left: 0, above: false });

  function toggle() {
    open = !open;
    if (!open) return;
    const r = root.getBoundingClientRect();
    const H = 250;
    const above = window.innerHeight - r.bottom < H + 12 && r.top > H;
    place = { top: above ? r.top - 6 : r.bottom + 6, left: Math.min(r.left, window.innerWidth - 268), above };
    queueMicrotask(() => pop?.querySelector<HTMLElement>(".d.sel")?.focus());
  }
  function pick(d: number) {
    value = d;
    open = false;
    root.querySelector("button")?.focus();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); open = false; root.querySelector("button")?.focus(); }
  }
  function onWindowClick(e: Event) {
    const t = e.target as Node;
    if (open && !root.contains(t) && !pop?.contains(t)) open = false;
  }

  // Close on a press outside, seen before anything else: dialogs stop click
  // propagation, so a window click listener would miss presses inside them.
  $effect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => onWindowClick(e);
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  });
</script>

<svelte:window onresize={() => (open = false)} />
<svelte:document onscrollcapture={(e) => { if (open && !pop?.contains(e.target as Node)) open = false; }} />

<div class="dp" bind:this={root}>
  <button type="button" class="trigger" aria-haspopup="dialog" aria-expanded={open} aria-label={label} onclick={toggle} {onkeydown}>
    <Icon name="calendar-clock" size={14} />
    <span class="text">le {value}{value === 31 ? " (ou dernier jour)" : ""}</span>
    <Icon name="chevron-down" size={14} />
  </button>
  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="pop glass-strong anim-drop" role="dialog" tabindex="-1" aria-label={label} bind:this={pop} use:portal {onkeydown}
      style:left="{place.left}px" style:top={place.above ? "auto" : `${place.top}px`} style:bottom={place.above ? `${window.innerHeight - place.top}px` : "auto"}>
      <div class="grid">
        {#each Array.from({ length: 31 }, (_, i) => i + 1) as d (d)}
          <button type="button" class="d" class:sel={d === value} aria-pressed={d === value} onclick={() => pick(d)}>{d}</button>
        {/each}
      </div>
      <p class="hint">29, 30, 31 : le dernier jour pour les mois plus courts.</p>
    </div>
  {/if}
</div>

<style>
  .dp { position: relative; display: flex; min-width: 0; }
  .trigger {
    display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 8px 11px; cursor: pointer; font: inherit; text-align: left;
  }
  .trigger :global(svg:first-child) { color: var(--text-muted); }
  .trigger:hover, .trigger[aria-expanded="true"] { border-color: var(--accent); }
  .text { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pop { position: fixed; z-index: var(--z-popover); width: 260px; padding: 10px; border-radius: 12px; }
  .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
  .d { aspect-ratio: 1; border-radius: 8px; border: none; background: transparent; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .d:hover { background: var(--surface-strong); }
  .d.sel { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .d:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .hint { margin: 8px 2px 0; font-size: 11px; color: var(--text-muted); }
</style>
