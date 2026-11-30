<script lang="ts">
  // One-line feedback floating above the command bar (does not push the page).
  // Goes away by itself (see say()); click to close it now.
  import { fly } from "svelte/transition";
  import type { ToastKind } from "../lib/app.svelte";
  import Icon from "./Icon.svelte";
  let { message, kind = "info", onclose }: { message: string; kind?: ToastKind; onclose: () => void } = $props();
</script>

<div class="slot" role="status" aria-live="polite">
  {#if message}
    {#key message}
      <button class="toast glass-strong {kind}" title="Fermer" in:fly={{ y: 8, duration: 180 }} out:fly={{ y: 6, duration: 160 }} onclick={onclose}>
        <Icon name={kind === "ok" ? "circle-check" : kind === "error" ? "circle-alert" : "info"} size={15} />
        <span>{message}</span>
        <span class="x" aria-hidden="true"><Icon name="x" size={13} /></span>
      </button>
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
    pointer-events: auto; cursor: pointer;
    display: flex; align-items: center; gap: 8px;
    max-width: min(760px, 100%);
    padding: 7px 10px 7px 12px;
    border-radius: 999px;
    font: inherit; font-size: 14px; text-align: left;
    color: var(--text-muted);
  }
  .toast span:not(.x) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x { display: inline-flex; opacity: 0.5; margin-left: 2px; }
  .toast:hover .x { opacity: 1; }
  .ok { color: var(--ok); }
  .error { color: var(--error); }
</style>
