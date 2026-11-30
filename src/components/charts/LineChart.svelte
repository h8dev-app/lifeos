<script lang="ts">
  import { formatEuros, monthLabel } from "../../lib/finance/finance";

  // One series over the months (running savings): 2px line, 8px markers,
  // zero baseline when values go negative, crosshair + tooltip on hover.
  let { months, values, color = "var(--accent)", label }: {
    months: string[];
    values: number[]; // cents
    color?: string;
    label: string;
  } = $props();

  const H = 200;
  const PAD = { top: 14, right: 16, bottom: 26, left: 64 };
  let width = $state(640);
  let hover = $state<number | null>(null);

  const lo = $derived(Math.min(0, ...values));
  const hi = $derived(Math.max(1, ...values));
  const plotW = $derived(Math.max(100, width - PAD.left - PAD.right));
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (months.length > 1 ? (i / (months.length - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const path = $derived(values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" "));
  const area = $derived(`${path} L${x(values.length - 1)},${y(Math.max(lo, 0))} L${x(0)},${y(Math.max(lo, 0))} Z`);
  const ticks = $derived([lo, (lo + hi) / 2, hi].filter((v, i, a) => a.indexOf(v) === i));

  function move(e: PointerEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = e.clientX - r.left - PAD.left;
    hover = Math.max(0, Math.min(months.length - 1, Math.round((px / plotW) * (months.length - 1))));
  }
</script>

<div class="line" bind:clientWidth={width}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <svg width={width} height={H} role="img" aria-label="{label} : {values.map((v, i) => `${monthLabel(months[i])} ${formatEuros(v, true)}`).join(', ')}"
    onpointermove={move} onpointerleave={() => (hover = null)}>
    {#each ticks as t (t)}
      <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} class="grid" />
      <text x={PAD.left - 8} y={y(t) + 4} class="tick">{formatEuros(t, true)}</text>
    {/each}
    {#if lo < 0}<line x1={PAD.left} x2={PAD.left + plotW} y1={y(0)} y2={y(0)} class="zero" />{/if}
    <path d={area} style:fill={color} opacity="0.12" />
    <path d={path} fill="none" style:stroke={color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    {#each values as v, i (i)}
      <circle cx={x(i)} cy={y(v)} r={hover === i ? 5 : 4} style:fill={color} stroke="var(--panel)" stroke-width="2" />
      <text x={x(i)} y={H - 8} class="mlabel">{monthLabel(months[i], true)}</text>
    {/each}
    {#if hover !== null}<line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} class="cross" />{/if}
  </svg>
  {#if hover !== null}
    <div class="tip" style:left="{Math.min(width - 170, Math.max(0, x(hover) - 80))}px">
      <strong>{monthLabel(months[hover])}</strong>
      <span>{label}<b>{formatEuros(values[hover])}</b></span>
    </div>
  {/if}
</div>

<style>
  .line { position: relative; width: 100%; }
  svg { display: block; overflow: visible; touch-action: none; }
  .grid { stroke: var(--border); }
  .zero { stroke: var(--text-muted); opacity: 0.6; stroke-dasharray: 3 3; }
  .tick { font-size: 11px; fill: var(--text-muted); text-anchor: end; font-variant-numeric: tabular-nums; }
  .mlabel { font-size: 11px; fill: var(--text-muted); text-anchor: middle; text-transform: capitalize; }
  .cross { stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .tip {
    position: absolute; top: 0; width: 160px; display: flex; flex-direction: column; gap: 3px; padding: 8px 11px;
    border-radius: 9px; background: var(--popup); border: 1px solid var(--border); box-shadow: var(--shadow); font-size: 12px; pointer-events: none;
  }
  .tip strong { text-transform: capitalize; }
  .tip span { display: flex; gap: 8px; color: var(--text-muted); }
  .tip b { margin-left: auto; color: var(--text); font-variant-numeric: tabular-nums; }
</style>
