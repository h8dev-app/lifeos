<script lang="ts">
  import { rng } from "./rand";
  // Synthwave: striped neon sun, wireframe mountains, glowing grid rolling forward.
  // `still` (small previews): the grid is drawn flat, without the 3D plane.
  let { still = false }: { still?: boolean } = $props();
  const floorV = Array.from({ length: 25 }, (_, i) => -2400 + i * 200);
  const floorH = [568, 580, 598, 624, 660, 712, 784, 884];
  const r = rng(5);
  const stars = Array.from({ length: 70 }, () => ({ x: r() * 1600, y: r() * 380, s: 0.5 + r() * 1.4, o: 0.3 + r() * 0.6 }));
  // Gaps in the lower half of the sun, wider near the horizon.
  const cuts = [0, 1, 2, 3, 4, 5].map((i) => ({ y: 470 + i * 16 + i * i * 1.5, h: 4 + i * 2.2 }));
  const ridgeL = "M-20 560 L120 470 L220 520 L330 420 L450 510 L560 455 L640 560 Z";
  const ridgeR = "M960 560 L1040 470 L1150 520 L1260 400 L1380 500 L1480 440 L1620 520 L1620 560 Z";
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="ne-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#080313" /><stop offset="0.4" stop-color="#1c0838" /><stop offset="0.6" stop-color="#4a1260" /><stop offset="0.63" stop-color="#7a1d70" />
    </linearGradient>
    <linearGradient id="ne-sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe86b" /><stop offset="0.55" stop-color="#ff8a5c" /><stop offset="1" stop-color="#ff3d9a" />
    </linearGradient>
    <mask id="ne-cuts">
      <rect width="1600" height="900" fill="#fff" />
      {#each cuts as c (c.y)}<rect x="0" y={c.y} width="1600" height={c.h} fill="#000" />{/each}
    </mask>
    <radialGradient id="ne-glow"><stop offset="0" stop-color="#ff3d9a" stop-opacity="0.45" /><stop offset="1" stop-color="#ff3d9a" stop-opacity="0" /></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#ne-sky)" />
  <g fill="#ffffff">{#each stars as s, i (i)}<circle cx={s.x} cy={s.y} r={s.s} opacity={s.o} />{/each}</g>
  <circle cx="800" cy="440" r="330" fill="url(#ne-glow)" />
  <circle class="sun" cx="800" cy="440" r="190" fill="url(#ne-sun)" mask="url(#ne-cuts)" />
  <g fill="#14061f" stroke="#ff5ad1" stroke-width="2" stroke-linejoin="round">
    <path d={ridgeL} /><path d={ridgeR} />
  </g>
  <g fill="none" stroke="#ff5ad1" stroke-width="1" opacity="0.5">
    <path d="M120 470 L180 560 M330 420 L300 560 M330 420 L400 560 M560 455 L520 560" />
    <path d="M1040 470 L1090 560 M1260 400 L1220 560 M1260 400 L1320 560 M1480 440 L1440 560" />
  </g>
  {#if still}
    <rect y="560" width="1600" height="340" fill="#120522" />
    <g stroke="#30d6ff" stroke-width="3" opacity="0.8">{#each floorV as x (x)}<line x1="800" y1="560" x2={x + 800} y2="900" />{/each}</g>
    <g stroke="#ff5ad1" stroke-width="3">{#each floorH as y (y)}<line x1="0" y1={y} x2="1600" y2={y} />{/each}</g>
  {/if}
  <rect x="0" y="558" width="1600" height="4" fill="#ff5ad1" />
  <rect x="0" y="554" width="1600" height="12" fill="#ff5ad1" opacity="0.25" />
</svg>
{#if !still}<div class="floor"><div class="grid"></div></div>{/if}

<style>
  /* Grid floor: a flat plane tilted in 3D below the horizon (560/900 of the drawing). */
  .floor {
    position: absolute; left: 0; right: 0; top: 62.4%; bottom: 0; overflow: hidden;
    background: linear-gradient(#1a0730, #0a0314);
    perspective: 300px; perspective-origin: 50% 0;
  }
  .grid {
    position: absolute; left: -100%; right: -100%; top: 0; height: 260%;
    transform-origin: 50% 0; transform: rotateX(60deg);
    background-image:
      linear-gradient(rgba(255, 90, 209, 0.85) 2px, transparent 2px),
      linear-gradient(90deg, rgba(48, 214, 255, 0.7) 2px, transparent 2px);
    background-size: 50px 50px;
    background-position: 50% 0;
    -webkit-mask-image: linear-gradient(transparent, #000 18%);
    mask-image: linear-gradient(transparent, #000 18%);
    animation: roll 1.2s linear infinite;
  }
  .sun { animation: pulse 6s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  @keyframes roll { to { background-position: 50% 50px; } }
  @keyframes pulse { to { transform: scale(1.025); } }
</style>
