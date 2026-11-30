<script lang="ts">
  import { formatEuros, type CategoryTotal } from "../../lib/finance/finance";

  // Share of each category: a thin ring with 2px gaps between slices, the
  // total in the middle, a legend that doubles as direct labels; hover a
  // slice or a legend row for its amount.
  let { rows, title = "Total", onpick }: { rows: CategoryTotal[]; title?: string; onpick?: (id: string | null) => void } = $props();

  const R = 80;
  const W = 22;
  const C = 2 * Math.PI * R;
  let hover = $state<number | null>(null);
  const total = $derived(rows.reduce((n, r) => n + r.cents, 0));
  // Each slice: dash length and offset along the circle (2px gap = surface).
  const arcs = $derived.by(() => {
    let at = 0;
    return rows.map((r) => {
      const len = r.share * C;
      const a = { len: Math.max(0, len - (rows.length > 1 ? 2 : 0)), offset: -at };
      at += len;
      return a;
    });
  });
</script>

<div class="donut">
  <svg viewBox="0 0 200 200" role="img" aria-label="{title} : {rows.map((r) => `${r.name} ${Math.round(r.share * 100)} %`).join(', ')}">
    <circle cx="100" cy="100" r={R} class="track" stroke-width={W} />
    {#each rows as r, i (r.name)}
      <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
      <circle cx="100" cy="100" r={R} fill="none" style:stroke={r.color} stroke-width={hover === i ? W + 6 : W}
        stroke-dasharray="{arcs[i].len} {C}" stroke-dashoffset={arcs[i].offset} transform="rotate(-90 100 100)"
        class="slice" class:dim={hover !== null && hover !== i}
        onmouseenter={() => (hover = i)} onmouseleave={() => (hover = null)} onclick={() => onpick?.(r.id)} />
    {/each}
    <text x="100" y="94" class="c-label">{hover !== null ? rows[hover].name : title}</text>
    <text x="100" y="118" class="c-value">{formatEuros(hover !== null ? rows[hover].cents : total, true)}</text>
  </svg>
  <ul class="legend">
    {#each rows as r, i (r.name)}
      <li>
        <button type="button" class:on={hover === i} disabled={!onpick} onmouseenter={() => (hover = i)} onmouseleave={() => (hover = null)}
          onfocus={() => (hover = i)} onblur={() => (hover = null)} onclick={() => onpick?.(r.id)}>
          <i style:background={r.color}></i>
          <span class="name">{r.name}</span>
          <span class="pct">{Math.round(r.share * 100)} %</span>
          <span class="amt">{formatEuros(r.cents, true)}</span>
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  .donut { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
  svg { width: 200px; height: 200px; flex-shrink: 0; }
  .track { fill: none; stroke: var(--surface); }
  .slice { cursor: pointer; transition: stroke-width 160ms var(--ease), opacity 160ms var(--ease); }
  .slice.dim { opacity: 0.45; }
  .c-label { text-anchor: middle; font-size: 12px; fill: var(--text-muted); }
  .c-value { text-anchor: middle; font-size: 20px; font-weight: 600; fill: var(--text); font-variant-numeric: tabular-nums; }
  .legend { list-style: none; margin: 0; padding: 0; flex: 1; min-width: 200px; max-width: 560px; display: flex; flex-direction: column; gap: 2px; }
  .legend button {
    width: 100%; display: grid; grid-template-columns: 12px 1fr auto auto; gap: 10px; align-items: center; padding: 5px 8px;
    border: none; border-radius: 7px; background: transparent; color: var(--text); font: inherit; font-size: 13px; text-align: left; cursor: pointer;
  }
  .legend button:disabled { cursor: default; }
  .legend button.on { background: var(--surface); }
  .legend i { width: 10px; height: 10px; border-radius: 3px; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pct { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .amt { font-variant-numeric: tabular-nums; min-width: 70px; text-align: right; }
</style>
