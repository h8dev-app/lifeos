<script lang="ts">
  import Icon from "../Icon.svelte";
  import type { IconName } from "../../lib/ui/iconNames";

  // A hero number: label, value, one line of context.
  let { label, value, icon, note = "", tone = "" }: {
    label: string;
    value: string;
    icon: IconName;
    note?: string;
    /** "bad" = shown with the error colour and its icon (a deficit…). */
    tone?: "" | "bad";
  } = $props();
</script>

<div class="kpi" class:bad={tone === "bad"}>
  <span class="label"><Icon name={tone === "bad" ? "circle-alert" : icon} size={14} /> {label}</span>
  <strong>{value}</strong>
  {#if note}<span class="note">{note}</span>{/if}
</div>

<style>
  .kpi { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); min-width: 0; }
  .label { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); }
  strong { font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .note { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bad { border-color: color-mix(in srgb, var(--error) 50%, var(--border)); }
  .bad .label { color: var(--error); }
</style>
