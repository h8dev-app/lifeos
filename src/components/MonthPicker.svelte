<script lang="ts">
  import Icon from "./Icon.svelte";
  import { portal } from "../lib/ui/portal";

  // Month chooser drawn like a small calendar: the year with arrows, its 12
  // months in a grid. Value "YYYY-MM" ("" = none, when `emptyLabel` is set).
  let { value = $bindable(""), label, min = "", emptyLabel = "", placeholder = "Choisir un mois" }: {
    value?: string;
    label: string;
    /** Months before this one ("YYYY-MM") cannot be picked. */
    min?: string;
    /** Offer "no month" (e.g. "Sans fin"). */
    emptyLabel?: string;
    placeholder?: string;
  } = $props();

  const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  let open = $state(false);
  let year = $state(now.getFullYear());
  let root: HTMLDivElement;
  let pop: HTMLDivElement | undefined = $state();
  let place = $state({ top: 0, left: 0, above: false });

  const key = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
  const longLabel = (v: string) => {
    const [y, m] = v.split("-").map(Number);
    return new Date(y, m - 1, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  };

  function toggle() {
    open = !open;
    if (!open) return;
    year = Number((value || (min > thisMonth ? min : thisMonth)).slice(0, 4));
    const r = root.getBoundingClientRect();
    const H = 250;
    const above = window.innerHeight - r.bottom < H + 12 && r.top > H;
    place = { top: above ? r.top - 6 : r.bottom + 6, left: Math.min(r.left, window.innerWidth - 268), above };
    queueMicrotask(() => pop?.querySelector<HTMLElement>(".m.sel, .m.now")?.focus());
  }
  function pick(v: string) {
    value = v;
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

<div class="mp" bind:this={root}>
  <button type="button" class="trigger" class:placeholder={!value} aria-haspopup="dialog" aria-expanded={open} aria-label={label} onclick={toggle} {onkeydown}>
    <Icon name="calendar" size={14} />
    <span class="text">{value ? longLabel(value) : emptyLabel || placeholder}</span>
    <Icon name="chevron-down" size={14} />
  </button>
  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="pop glass-strong anim-drop" role="dialog" tabindex="-1" aria-label={label} bind:this={pop} use:portal {onkeydown}
      style:left="{place.left}px" style:top={place.above ? "auto" : `${place.top}px`} style:bottom={place.above ? `${window.innerHeight - place.top}px` : "auto"}>
      <div class="year">
        <button type="button" class="nav" aria-label="Année précédente" onclick={() => year--}><Icon name="chevron-left" size={16} /></button>
        <strong>{year}</strong>
        <button type="button" class="nav" aria-label="Année suivante" onclick={() => year++}><Icon name="chevron-right" size={16} /></button>
      </div>
      <div class="grid">
        {#each MONTHS as m, i (m)}
          {@const k = key(year, i)}
          <button type="button" class="m" class:sel={k === value} class:now={k === thisMonth} disabled={!!min && k < min}
            aria-pressed={k === value} aria-label={longLabel(k)} onclick={() => pick(k)}>{m}</button>
        {/each}
      </div>
      <div class="foot">
        <button type="button" class="link" disabled={!!min && thisMonth < min} onclick={() => pick(thisMonth)}>Ce mois-ci</button>
        {#if emptyLabel}<button type="button" class="link" class:on={!value} onclick={() => pick("")}>{emptyLabel}</button>{/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .mp { position: relative; display: flex; min-width: 0; }
  .trigger {
    display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 8px 11px; cursor: pointer; font: inherit; text-align: left;
  }
  .trigger :global(svg:first-child) { color: var(--text-muted); }
  .trigger:hover, .trigger[aria-expanded="true"] { border-color: var(--accent); }
  .text { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .placeholder .text { color: var(--text-muted); }
  .pop { position: fixed; z-index: var(--z-popover); width: 260px; padding: 10px; border-radius: 12px; }
  .year { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .year strong { font-size: 15px; font-variant-numeric: tabular-nums; }
  .nav { display: inline-flex; padding: 5px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer; }
  .nav:hover { border-color: var(--accent); }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
  .m { padding: 9px 0; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
  .m:hover:not(:disabled) { background: var(--surface-strong); }
  .m.now { border-color: var(--border); }
  .m.sel { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .m:disabled { color: var(--text-muted); opacity: 0.4; cursor: default; }
  .m:focus-visible, .nav:focus-visible, .link:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .foot { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border); }
  .link { background: none; border: none; padding: 2px 4px; color: var(--accent); font: inherit; font-size: 12px; cursor: pointer; border-radius: 5px; }
  .link.on { font-weight: 600; }
  .link:disabled { color: var(--text-muted); cursor: default; }
</style>
