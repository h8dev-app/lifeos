<script lang="ts">
  import Icon from "../Icon.svelte";
  import { portal } from "../../lib/ui/portal";
  import { focusOnMount } from "../../lib/ui/focus";
  import { KINDS, searchItems, type LinkItem, type LinkKind } from "../../lib/links/links";

  // Search box over everything that can be linked (clients, tasks, goals,
  // projects, agenda, notes, habits), under the "Lier…" button.
  let { items, exclude, only = null, anchor, onpick, onclose }: {
    items: LinkItem[];
    exclude: Set<string>;
    /** Kinds offered (all when null). */
    only?: LinkKind[] | null;
    anchor: DOMRect;
    onpick: (i: LinkItem) => void;
    onclose: () => void;
  } = $props();

  let pop: HTMLDivElement | undefined = $state();
  let query = $state("");
  let active = $state(0);
  const results = $derived(searchItems(only ? items.filter((i) => only!.includes(i.kind)) : items, query, exclude, 40));
  $effect(() => { void query; active = 0; });

  const H = 340;
  const above = $derived(window.innerHeight - anchor.bottom < H && anchor.top > H);
  const left = $derived(Math.max(8, Math.min(anchor.left, window.innerWidth - 348)));

  $effect(() => {
    const down = (e: PointerEvent) => { if (!pop?.contains(e.target as Node)) onclose(); };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  });
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onclose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(results.length - 1, active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, active - 1); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (results[active]) onpick(results[active]); }
  }
</script>

<div class="pop glass-strong anim-drop" bind:this={pop} use:portal role="dialog" aria-label="Lier un élément"
  style:left="{left}px" style:top={above ? "auto" : `${anchor.bottom + 4}px`} style:bottom={above ? `${window.innerHeight - anchor.top + 4}px` : "auto"}>
  <label class="search"><Icon name="search" size={14} />
    <input bind:value={query} use:focusOnMount onkeydown={key} placeholder="Client, tâche, objectif, note…" aria-label="Chercher" />
  </label>
  <div class="list" role="listbox">
    {#each results as i, n (i.kind + i.id)}
      <button type="button" role="option" aria-selected={n === active} class:active={n === active} class:done={i.done}
        onmouseenter={() => (active = n)} onclick={() => onpick(i)}>
        <Icon name={KINDS[i.kind].icon} size={14} />
        <span class="t">{i.title}</span>
        <small>{i.hint || KINDS[i.kind].label}</small>
      </button>
    {:else}
      <p class="none">{items.length ? "Rien ne correspond." : "…"}</p>
    {/each}
  </div>
</div>

<style>
  .pop { position: fixed; z-index: var(--z-popover); width: 340px; padding: 6px; border-radius: 12px; display: flex; flex-direction: column; gap: 4px; }
  .search { display: flex; align-items: center; gap: 7px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); }
  .search:focus-within { border-color: var(--accent); }
  .search input { flex: 1; min-width: 0; padding: 8px 0; border: none; background: none; color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; }
  .list { display: flex; flex-direction: column; max-height: 290px; overflow: auto; }
  button {
    display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; border: none; border-radius: 7px; background: none;
    color: var(--text); font: inherit; font-size: var(--fs-sm); text-align: left; cursor: pointer;
  }
  button.active { background: var(--accent-soft); }
  button :global(svg) { flex-shrink: 0; color: var(--text-muted); }
  .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .done .t { color: var(--text-muted); }
  small { flex-shrink: 0; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-2xs); color: var(--text-muted); }
  .none { margin: 8px; font-size: var(--fs-sm); color: var(--text-muted); }
</style>
