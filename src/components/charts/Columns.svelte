<script lang="ts">
  import { formatEuros, monthLabel } from "../../lib/finance/finance";

  // Columns per month, one y-scale. Grouped (incomes / expenses / transfers
  // side by side) or stacked (categories). Thin bars with rounded tops, 2px
  // gaps, recessive grid, legend above, hover a month for its values.
  type Series = { key: string; label: string; color: string };
  let { months, values, series, stacked = false }: {
    months: string[];
    /** values[seriesKey][monthIndex], in cents. */
    values: Record<string, number[]>;
    series: Series[];
    stacked?: boolean;
  } = $props();

  const H = 230;
  const PAD = { top: 12, right: 8, bottom: 26, left: 60 };
  let width = $state(640);
  let hover = $state<number | null>(null);

  const val = (key: string, i: number) => values[key]?.[i] ?? 0;
  const totals = $derived(months.map((_, i) => series.reduce((n, s) => n + val(s.key, i), 0)));
  const max = $derived(Math.max(1, ...(stacked ? totals : series.flatMap((s) => values[s.key] ?? []))));
  // Round gridlines: 1, 2 or 5 × a power of ten.
  const step = $derived.by(() => {
    const raw = max / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= raw)!;
  });
  const top = $derived(Math.ceil(max / step) * step);
  const ticks = $derived(Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step));
  const plotW = $derived(Math.max(100, width - PAD.left - PAD.right));
  const plotH = H - PAD.top - PAD.bottom;
  const groupW = $derived(plotW / Math.max(1, months.length));
  const bars = $derived(stacked ? 1 : series.length);
  const barW = $derived(Math.max(4, Math.min(stacked ? 34 : 22, (groupW * 0.7 - 2 * (bars - 1)) / bars)));
  const base = PAD.top + plotH;
  const h = (v: number) => (v / top) * plotH;
  const xGroup = (i: number) => PAD.left + i * groupW + (groupW - (barW * bars + 2 * (bars - 1))) / 2;

  /** Bar from y0 (bottom) of height hh; rounded top corners only when `round`. */
  function bar(x: number, y0: number, hh: number, round: boolean): string {
    const r = round ? Math.min(4, hh, barW / 2) : 0;
    return `M${x},${y0} v${-(hh - r)} q0,${-r} ${r},${-r} h${barW - 2 * r} q${r},0 ${r},${r} v${hh - r} z`;
  }

  /** Stacked segments of a month, bottom to top, 2px gap between them. */
  function stack(i: number) {
    const present = series.filter((s) => val(s.key, i) > 0);
    let y = base;
    return present.map((s, k) => {
      const hh = Math.max(1, h(val(s.key, i)) - (k ? 2 : 0));
      const seg = { key: s.key, color: s.color, d: bar(xGroup(i), y - (k ? 2 : 0), hh, k === present.length - 1) };
      y -= hh + (k ? 2 : 0);
      return seg;
    });
  }
</script>

<div class="cols" bind:clientWidth={width}>
  <div class="legend">
    {#each series as s (s.key)}<span><i style:background={s.color}></i>{s.label}</span>{/each}
  </div>
  <svg width={width} height={H} role="img" aria-label="Par mois : {series.map((s) => s.label).join(', ')}">
    {#each ticks as t (t)}
      <line x1={PAD.left} x2={PAD.left + plotW} y1={base - h(t)} y2={base - h(t)} class="grid" class:base={t === 0} />
      <text x={PAD.left - 8} y={base - h(t) + 4} class="tick">{formatEuros(t, true)}</text>
    {/each}
    {#each months as m, i (m)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <rect x={PAD.left + i * groupW} y={PAD.top} width={groupW} height={plotH} class="hit" class:on={hover === i}
        onmouseenter={() => (hover = i)} onmouseleave={() => (hover = null)} />
      {#if stacked}
        {#each stack(i) as seg (seg.key)}<path class="bar" style:fill={seg.color} d={seg.d} />{/each}
      {:else}
        {#each series as s, k (s.key)}
          {#if val(s.key, i) > 0}
            <path class="bar" style:fill={s.color} d={bar(xGroup(i) + k * (barW + 2), base, Math.max(2, h(val(s.key, i))), true)} />
          {/if}
        {/each}
      {/if}
      <text x={PAD.left + i * groupW + groupW / 2} y={H - 8} class="mlabel">{monthLabel(m, true)}</text>
    {/each}
  </svg>
  {#if hover !== null}
    {@const i = hover}
    <div class="tip" style:left="{Math.min(width - 210, Math.max(0, PAD.left + i * groupW + groupW / 2 - 100))}px">
      <strong>{monthLabel(months[i])}</strong>
      {#each series.filter((s) => !stacked || val(s.key, i) > 0) as s (s.key)}
        <span><i style:background={s.color}></i>{s.label}<b>{formatEuros(val(s.key, i))}</b></span>
      {/each}
      {#if stacked}<span class="total">Total<b>{formatEuros(totals[i])}</b></span>{/if}
    </div>
  {/if}
</div>

<style>
  .cols { position: relative; width: 100%; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 8px; font-size: 12px; color: var(--text-muted); }
  .legend span, .tip span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i, .tip i { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
  svg { display: block; overflow: visible; }
  .grid { stroke: var(--border); stroke-width: 1; }
  .grid.base { stroke: var(--text-muted); opacity: 0.5; }
  .tick { font-size: 11px; fill: var(--text-muted); text-anchor: end; font-variant-numeric: tabular-nums; }
  .mlabel { font-size: 11px; fill: var(--text-muted); text-anchor: middle; text-transform: capitalize; }
  .hit { fill: transparent; }
  .hit.on { fill: var(--accent-faint); }
  .bar { pointer-events: none; }
  .tip {
    position: absolute; top: 30px; width: 200px; display: flex; flex-direction: column; gap: 4px; padding: 9px 11px;
    border-radius: 9px; background: var(--popup); border: 1px solid var(--border); box-shadow: var(--shadow);
    font-size: 12px; pointer-events: none; z-index: 2;
  }
  .tip strong { text-transform: capitalize; margin-bottom: 2px; }
  .tip b { margin-left: auto; padding-left: 8px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tip .total { border-top: 1px solid var(--border); padding-top: 4px; margin-top: 2px; }
</style>
