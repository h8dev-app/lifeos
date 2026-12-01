<script lang="ts">
  // One-line feedback floating above the command bar (does not push the page).
  // Goes away by itself (see say()); click to close it now.
  import { fly } from "svelte/transition";
  import type { ToastAction, ToastKind } from "../lib/app.svelte";
  import Icon from "./Icon.svelte";
  let { message, kind = "info", action = null, onclose }: { message: string; kind?: ToastKind; action?: ToastAction | null; onclose: () => void } = $props();
</script>

<div class="slot" role="status" aria-live="polite">
  {#if message}
    {#key message}
      <div class="toast glass-strong {kind}" in:fly={{ y: 8, duration: 180 }} out:fly={{ y: 6, duration: 160 }}>
        <Icon name={kind === "ok" ? "circle-check" : kind === "error" ? "circle-alert" : "info"} size={15} />
        <span class="msg">{message}</span>
        {#if action}
          <button class="act" onclick={() => { action.run(); onclose(); }}>{action.label}</button>
        {/if}
        <button class="x" onclick={onclose} aria-label="Fermer" title="Fermer"><Icon name="x" size={13} /></button>
      </div>
    {/key}
  {/if}
</div>

<style>
  .slot {
    position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); z-index: 1;
    display: grid; justify-items: center; pointer-events: none;
  }
  .slot > :global(*) { grid-area: 1 / 1; }
  .toast {
    pointer-events: auto;
    display: flex; align-items: center; gap: 8px;
    max-width: min(760px, 100%);
    padding: 7px 10px 7px 12px;
    border-radius: 999px;
    font: inherit; font-size: 14px; text-align: left;
    color: var(--text-muted);
  }
  .msg { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .act {
    flex-shrink: 0; padding: 2px 10px; border-radius: var(--r-sm); font-weight: 600; font-size: var(--fs-sm);
    color: var(--accent); background: var(--accent-soft);
  }
  .act:hover { background: color-mix(in srgb, var(--accent) 26%, transparent); }
  .act { border: none; cursor: pointer; font: inherit; }
  .x { display: inline-flex; padding: 2px; border: none; border-radius: 50%; background: none; color: inherit; opacity: 0.55; cursor: pointer; margin-left: 2px; }
  .x:hover { opacity: 1; }
  .ok { color: var(--ok); }
  .error { color: var(--error); }
</style>
