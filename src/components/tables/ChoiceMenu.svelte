<script lang="ts">
  import { focusOnMount } from "../../lib/ui/focus";
  import Icon from "../Icon.svelte";
  import { portal } from "../../lib/ui/portal";
  import type { Column } from "../../lib/tables/tables";

  // List of a choice column's values, under a cell: a click picks one;
  // a new value can be typed (it is added to the column).
  let { column, value, anchor, onpick, onnew, onclose }: {
    column: Column;
    value: string;
    anchor: DOMRect;
    onpick: (value: string) => void;
    onnew: (value: string) => void;
    onclose: () => void;
  } = $props();

  let pop: HTMLDivElement | undefined = $state();
  let typed = $state("");
  const H = 300;
  const above = $derived(window.innerHeight - anchor.bottom < H && anchor.top > H);
  const exists = $derived(column.choices.some((c) => c.value.toLowerCase() === typed.trim().toLowerCase()));

  $effect(() => {
    const down = (e: PointerEvent) => { if (!pop?.contains(e.target as Node)) onclose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onclose(); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  });
  function submit() {
    const v = typed.trim();
    if (!v) return;
    const found = column.choices.find((c) => c.value.toLowerCase() === v.toLowerCase());
    if (found) onpick(found.value);
    else onnew(v);
  }
</script>

<div class="pop glass-strong anim-drop" bind:this={pop} use:portal role="listbox" aria-label={column.name}
  style:left="{Math.min(anchor.left, window.innerWidth - 240)}px"
  style:top={above ? "auto" : `${anchor.bottom + 4}px`} style:bottom={above ? `${window.innerHeight - anchor.top + 4}px` : "auto"}>
  <input bind:value={typed} use:focusOnMount placeholder="Chercher ou ajouter…" onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
  <div class="list">
    {#each column.choices.filter((c) => c.value.toLowerCase().includes(typed.trim().toLowerCase())) as c (c.value)}
      <button type="button" role="option" aria-selected={c.value === value} class:on={c.value === value} onclick={() => onpick(c.value)}>
        <i style:background={c.color}></i><span>{c.value}</span>
        {#if c.closed}<small>fin</small>{/if}
        {#if c.value === value}<Icon name="check" size={14} />{/if}
      </button>
    {/each}
    {#if typed.trim() && !exists}
      <button type="button" class="new" onclick={submit}><Icon name="plus" size={13} /> Ajouter « {typed.trim()} »</button>
    {/if}
    {#if value}
      <button type="button" class="clear" onclick={() => onpick("")}><Icon name="x" size={13} /> Vider</button>
    {/if}
  </div>
</div>

<style>
  .pop { position: fixed; z-index: var(--z-popover); width: 230px; padding: 6px; border-radius: 10px; display: flex; flex-direction: column; gap: 4px; }
  input { padding: 6px 9px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-sm); outline: none; }
  input:focus { border-color: var(--accent); }
  .list { display: flex; flex-direction: column; max-height: 240px; overflow: auto; }
  button {
    display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border: none; border-radius: 6px;
    background: none; color: var(--text); font: inherit; font-size: var(--fs-sm); text-align: left; cursor: pointer;
  }
  button:hover { background: var(--accent-soft); }
  button.on { font-weight: 600; }
  button span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  i { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
  small { font-size: var(--fs-2xs); color: var(--text-muted); }
  .new { color: var(--accent); }
  .clear { color: var(--text-muted); }
</style>
