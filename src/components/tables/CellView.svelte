<script lang="ts">
  import Icon from "../Icon.svelte";
  import { formatCell, type Column } from "../../lib/tables/tables";
  import { clock } from "../../lib/now.svelte";

  // A cell as shown (grid, board, form): choice as a coloured pill, check
  // box, amounts aligned, follow-up dates coloured when due.
  let { column, value }: { column: Column; value: string } = $props();
  const choice = $derived(column.type === "choice" ? column.choices.find((c) => c.value === value) : undefined);
  const due = $derived(column.type === "date" && column.followup && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value < clock.today ? "late" : value === clock.today ? "today" : "" : "");
</script>

{#if !value}
  <span class="empty"></span>
{:else if column.type === "choice"}
  <span class="pill" style:--c={choice?.color ?? "#94a3b8"}>{value}</span>
{:else if column.type === "check"}
  {#if value === "1"}<span class="yes" aria-label="Oui"><Icon name="check" size={14} /></span>{:else}<span>{value}</span>{/if}
{:else if column.type === "date"}
  <span class="date {due}">{#if due}<Icon name="bell" size={11} />{/if}{formatCell("date", value, clock.today)}</span>
{:else if column.type === "money" || column.type === "number"}
  <span class="num">{formatCell(column.type, value)}</span>
{:else}
  <span class="text" class:muted={column.type === "longtext"}>{column.type === "longtext" ? value.split("\n")[0] : value}</span>
{/if}

<style>
  .pill {
    display: inline-block; max-width: 100%; padding: 1px 8px; border-radius: var(--r-pill); font-size: var(--fs-xs); font-weight: 600;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: middle;
    color: color-mix(in srgb, var(--c) 70%, var(--text)); background: color-mix(in srgb, var(--c) 20%, transparent);
    border: 1px solid color-mix(in srgb, var(--c) 40%, transparent);
  }
  .yes { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: var(--accent); color: var(--on-accent); }
  .num { display: block; text-align: right; font-variant-numeric: tabular-nums; }
  .date { display: inline-flex; align-items: center; gap: 4px; font-variant-numeric: tabular-nums; }
  .date.today { color: var(--warn, #f59e0b); font-weight: 600; }
  .date.late { color: var(--error); font-weight: 600; }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; }
  .muted { color: var(--text-2); }
</style>
