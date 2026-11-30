<script lang="ts">
  import { rng } from "./rand";
  // Snowy evening: moon, snowy hills, firs with snow, a lit cabin, falling snow.
  const r = rng(23);
  const stars = Array.from({ length: 50 }, () => ({ x: r() * 1600, y: r() * 320, s: 0.6 + r() * 1.3 }));
  /** Fir with three tiers, each topped with snow. */
  const firs = [
    { x: 120, b: 790, h: 300 }, { x: 260, b: 770, h: 220 }, { x: 420, b: 800, h: 260 }, { x: 980, b: 760, h: 200 },
    { x: 1360, b: 800, h: 280 }, { x: 1500, b: 780, h: 230 }, { x: 640, b: 720, h: 150 }
  ];
  const tiers = (f: { x: number; b: number; h: number }) =>
    [0, 1, 2].map((t) => {
      const top = f.b - f.h + t * f.h * 0.24;
      const bot = f.b - f.h * 0.12 - (2 - t) * f.h * 0.22;
      const half = f.h * 0.2 + t * f.h * 0.09;
      return { top, bot, half };
    });
  const flakes = (n: number, seed: number) => {
    const q = rng(seed);
    return Array.from({ length: n }, () => ({ x: q() * 1600, y: q() * 900, s: 1.2 + q() * 2.6 }));
  };
  const near = flakes(70, 3);
  const far = flakes(90, 5);
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="sa-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a1430" /><stop offset="0.6" stop-color="#1f3a6b" /><stop offset="1" stop-color="#3f5f94" />
    </linearGradient>
    <radialGradient id="sa-moon"><stop offset="0" stop-color="#f3f7ff" stop-opacity="0.45" /><stop offset="1" stop-color="#f3f7ff" stop-opacity="0" /></radialGradient>
    <radialGradient id="sa-win"><stop offset="0" stop-color="#ffd77a" stop-opacity="0.7" /><stop offset="1" stop-color="#ffd77a" stop-opacity="0" /></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sa-sky)" />
  <g fill="#ffffff">{#each stars as s, i (i)}<circle cx={s.x} cy={s.y} r={s.s} opacity="0.7" />{/each}</g>
  <circle cx="300" cy="150" r="160" fill="url(#sa-moon)" />
  <circle cx="300" cy="150" r="52" fill="#f4f7ff" />
  <path d="M-20 600 L200 420 L360 520 L560 360 L760 520 L940 430 L1140 540 L1340 400 L1620 560 L1620 900 L-20 900 Z" fill="#2c4675" />
  <path d="M200 420 L240 452 L214 450 L190 470 L170 446 Z M560 360 L610 400 L580 396 L556 420 L530 394 Z M1340 400 L1384 436 L1352 432 L1330 452 L1308 430 Z" fill="#dfe8f7" />
  <g class="snow far" fill="#ffffff" opacity="0.55">
    {#each far as f, i (i)}<circle cx={f.x} cy={f.y} r={f.s * 0.6} /><circle cx={f.x} cy={f.y - 900} r={f.s * 0.6} />{/each}
  </g>
  <path d="M-20 700 Q 300 620 700 690 T 1620 660 L1620 900 L-20 900 Z" fill="#c4d4ec" />
  {#each firs as f (f.x)}
    <g>
      <rect x={f.x - f.h * 0.03} y={f.b - f.h * 0.12} width={f.h * 0.06} height={f.h * 0.14} fill="#3b2a20" />
      {#each tiers(f) as t, i (i)}
        <path d="M{f.x} {t.top} L{f.x + t.half} {t.bot} L{f.x - t.half} {t.bot} Z" fill="#183a3c" />
        <path d="M{f.x} {t.top} L{f.x + t.half * 0.42} {t.top + (t.bot - t.top) * 0.42} q{-t.half * 0.21} 8 {-t.half * 0.42} 0 q{-t.half * 0.21} 8 {-t.half * 0.42} 0 Z" fill="#eef4ff" />
      {/each}
    </g>
  {/each}
  <!-- cabin -->
  <circle class="win-glow" cx="1120" cy="745" r="90" fill="url(#sa-win)" />
  <rect x="1050" y="710" width="150" height="90" fill="#6b3f2a" />
  <path d="M1036 714 L1125 650 L1214 714 Z" fill="#eef4ff" />
  <rect x="1170" y="650" width="18" height="40" fill="#5a3322" /><rect x="1166" y="646" width="26" height="8" rx="4" fill="#eef4ff" />
  <rect x="1080" y="730" width="34" height="30" rx="3" fill="#ffd77a" /><rect x="1140" y="740" width="30" height="60" rx="3" fill="#4a2a1b" />
  <g class="smoke" fill="#dfe8f7" opacity="0.5"><circle cx="1179" cy="630" r="9" /><circle cx="1186" cy="606" r="12" /><circle cx="1178" cy="578" r="15" /></g>
  <path d="M-20 790 Q 400 730 820 800 T 1620 780 L1620 900 L-20 900 Z" fill="#e8eff9" />
  <g class="snow near" fill="#ffffff">
    {#each near as f, i (i)}<circle cx={f.x} cy={f.y} r={f.s} /><circle cx={f.x} cy={f.y - 900} r={f.s} />{/each}
  </g>
</svg>

<style>
  .snow { animation: fall 30s linear infinite; }
  .snow.far { animation-duration: 48s; }
  .smoke { animation: smoke 6s ease-in-out infinite alternate; }
  .win-glow { animation: glow 3s ease-in-out infinite alternate; }
  @keyframes fall { from { transform: translate(0, 0); } to { transform: translate(40px, 900px); } }
  @keyframes smoke { to { transform: translate(14px, -18px); opacity: 0.25; } }
  @keyframes glow { to { opacity: 0.6; } }
</style>
