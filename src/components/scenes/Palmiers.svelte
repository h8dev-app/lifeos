<script lang="ts">
  import { rng } from "./rand";
  // Tropical sunset: striped sky, big sun on the sea, swaying palm trees.
  const r = rng(11);
  const stars = Array.from({ length: 40 }, () => ({ x: r() * 1600, y: r() * 230, s: 0.6 + r() * 1.4, o: 0.25 + r() * 0.5 }));
  const reflect = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ y: 580 + i * 22 + i * i * 2, w: 300 - i * 28, d: i * 0.35 }));
  /** Fronds around a crown, as rotation angles (degrees) and lengths. */
  const fronds = [
    { a: -172, l: 230 }, { a: -140, l: 250 }, { a: -105, l: 210 }, { a: -70, l: 240 },
    { a: -35, l: 260 }, { a: -5, l: 240 }, { a: 25, l: 210 }, { a: 155, l: 200 },
  ];
  const frond = (l: number) =>
    `M0 0 C ${l * 0.3} -${l * 0.28} ${l * 0.7} -${l * 0.22} ${l} ${l * 0.18} C ${l * 0.68} -${l * 0.02} ${l * 0.32} -${l * 0.04} 0 0 Z`;
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="pa-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#21103a" /><stop offset="0.35" stop-color="#5a1f5e" /><stop offset="0.55" stop-color="#b23a6a" />
      <stop offset="0.68" stop-color="#ee6a5e" /><stop offset="0.75" stop-color="#ffb36b" />
    </linearGradient>
    <linearGradient id="pa-sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff0a0" /><stop offset="1" stop-color="#ff7a52" />
    </linearGradient>
    <linearGradient id="pa-sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5a2160" /><stop offset="1" stop-color="#170a24" />
    </linearGradient>
    <clipPath id="pa-above"><rect width="1600" height="600" /></clipPath>
  </defs>
  <rect width="1600" height="900" fill="url(#pa-sky)" />
  <g fill="#ffffff">{#each stars as s, i (i)}<circle cx={s.x} cy={s.y} r={s.s} opacity={s.o} />{/each}</g>
  <circle cx="800" cy="600" r="200" fill="url(#pa-sun)" clip-path="url(#pa-above)" />
  <g fill="#3b1446" opacity="0.55">
    <rect x="560" y="470" width="480" height="8" /><rect x="580" y="510" width="440" height="12" /><rect x="610" y="552" width="380" height="16" />
  </g>
  <rect y="600" width="1600" height="300" fill="url(#pa-sea)" />
  <g fill="#ffc07a">
    {#each reflect as f (f.y)}<rect class="shine" x={800 - f.w / 2} y={f.y} width={f.w} height="5" rx="2.5" style:animation-delay="{f.d}s" />{/each}
  </g>
  <path d="M1180 602 q60 -40 150 -30 q70 4 130 30 z" fill="#1c0a26" />
  <g fill="#1c0a26">
    <path d="M1300 580 q4 -40 -6 -70" stroke="#1c0a26" stroke-width="6" fill="none" />
    <path d="M1294 510 q30 -14 52 8 q-26 -6 -52 -8 z M1294 510 q-28 -12 -50 8 q24 -6 50 -8 z M1294 510 q10 -26 36 -26 q-20 10 -36 26 z" />
  </g>
  <g class="birds" fill="none" stroke="#2a0e33" stroke-width="3.5" stroke-linecap="round">
    <path d="M980 300 q10 -10 20 0 q10 -10 20 0" /><path d="M1040 330 q8 -8 16 0 q8 -8 16 0" /><path d="M930 340 q7 -7 14 0 q7 -7 14 0" />
  </g>

  <!-- left palm -->
  <g class="palm left" fill="#12061a">
    <path d="M168 920 C 200 780 236 620 336 444" stroke="#12061a" stroke-width="30" stroke-linecap="round" fill="none" />
    <g transform="translate(336 444)">
      {#each fronds as f (f.a)}<path d={frond(f.l)} transform="rotate({f.a})" />{/each}
      <circle cx="-8" cy="14" r="13" /><circle cx="12" cy="18" r="12" /><circle cx="2" cy="30" r="11" />
    </g>
  </g>
  <!-- right palm, smaller -->
  <g class="palm right" fill="#160820">
    <path d="M1490 920 C 1470 800 1440 690 1366 560" stroke="#160820" stroke-width="22" stroke-linecap="round" fill="none" />
    <g transform="translate(1366 560) scale(-0.75 0.75)">
      {#each fronds as f (f.a)}<path d={frond(f.l)} transform="rotate({f.a})" />{/each}
      <circle cx="-8" cy="14" r="13" /><circle cx="12" cy="18" r="12" />
    </g>
  </g>
  <path d="M-20 900 L-20 840 Q 300 800 620 850 T 1000 860 Q 1300 820 1620 860 L1620 900 Z" fill="#0d0513" />
</svg>

<style>
  .shine { animation: shine 2.8s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  .palm { transform-box: view-box; animation: sway 7s ease-in-out infinite alternate; }
  .palm.left { transform-origin: 168px 920px; }
  .palm.right { transform-origin: 1490px 920px; animation-delay: -3s; }
  .birds { animation: fly 30s linear infinite; }
  @keyframes shine { from { opacity: 0.35; transform: scaleX(0.85); } to { opacity: 0.85; transform: scaleX(1.05); } }
  @keyframes sway { from { transform: rotate(-1.2deg); } to { transform: rotate(1.4deg); } }
  @keyframes fly { from { transform: translateX(-200px); } to { transform: translateX(260px); } }
</style>
