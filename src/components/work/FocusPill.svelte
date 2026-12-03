<script lang="ts">
  import Icon from "../Icon.svelte";
  import { focus, extendFocus, stopFocus } from "../../lib/work/focus.svelte";
  import { clockText, elapsedMs, remainingMs } from "../../lib/work/sessions";
  import { done } from "../../lib/app.svelte";

  // The running session in the top bar: time left (or spent), what it is
  // for; a click shows Stop / +10 min.
  let open = $state(false);
  let root: HTMLDivElement;
  const s = $derived(focus.running!);
  const left = $derived(remainingMs(s, focus.now));
  const shown = $derived(left === null ? clockText(elapsedMs(s, focus.now)) : clockText(left));
  $effect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!root.contains(e.target as Node)) open = false; };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  });
</script>

<div class="fp" bind:this={root}>
  <button type="button" class="pill glass" onclick={() => (open = !open)} aria-expanded={open} title="Séance : {focus.title}">
    <span class="dot"></span><b>{shown}</b><span class="t">{focus.title}</span>
  </button>
  {#if open}
    <div class="menu glass-strong anim-drop">
      <p><b>{focus.title}</b>{#if focus.quiet}<small><Icon name="bell" size={11} /> notifications en pause</small>{/if}</p>
      <div class="acts">
        <button type="button" class="ui-btn sm" onclick={() => done(() => extendFocus(10))}>+10 min</button>
        <button type="button" class="ui-btn sm primary" onclick={() => { open = false; done(stopFocus); }}><Icon name="square" size={12} /> Arrêter</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .fp { position: relative; }
  .pill { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px; border-radius: var(--r-pill); border: 1px solid color-mix(in srgb, var(--accent) 50%, transparent); color: var(--text); font: inherit; font-size: var(--fs-sm); cursor: pointer; max-width: 230px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: pulse 2s ease-in-out infinite; flex-shrink: 0; }
  @keyframes pulse { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
  b { font-variant-numeric: tabular-nums; }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-2); }
  .menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: var(--z-popover); width: 240px; padding: 10px; border-radius: 12px; }
  .menu p { margin: 0 0 8px; display: flex; flex-direction: column; gap: 3px; font-size: var(--fs-sm); }
  .menu small { display: inline-flex; align-items: center; gap: 4px; color: var(--text-muted); font-size: var(--fs-2xs); }
  .acts { display: flex; gap: 6px; justify-content: flex-end; }
</style>
