<script lang="ts">
  import { wave } from "./rand";
  // Beach in the sun: sky, sea with moving waves, sand, umbrella, ball, gulls.
  const glints = Array.from({ length: 14 }, (_, i) => ({ x: 140 + ((i * 263) % 1340), y: 500 + ((i * 37) % 90), w: 18 + ((i * 7) % 26), d: (i % 7) * 0.6 }));
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="pl-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4fbbe8" /><stop offset="0.6" stop-color="#a6e1f6" /><stop offset="1" stop-color="#e2f6fc" />
    </linearGradient>
    <linearGradient id="pl-sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1d8fb0" /><stop offset="0.6" stop-color="#27b5c0" /><stop offset="1" stop-color="#5fd6cc" />
    </linearGradient>
    <radialGradient id="pl-sun">
      <stop offset="0" stop-color="#fffbe3" /><stop offset="0.35" stop-color="#fff4b5" stop-opacity="0.9" /><stop offset="1" stop-color="#fff4b5" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="pl-sand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6e2b3" /><stop offset="1" stop-color="#ebcf94" />
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#pl-sky)" />
  <circle cx="1250" cy="170" r="210" fill="url(#pl-sun)" />
  <circle cx="1250" cy="170" r="64" fill="#fffbea" />

  <g class="clouds" fill="#ffffff">
    <g opacity="0.9"><ellipse cx="300" cy="150" rx="90" ry="34" /><ellipse cx="350" cy="128" rx="60" ry="40" /><ellipse cx="250" cy="140" rx="50" ry="30" /></g>
    <g opacity="0.75"><ellipse cx="820" cy="95" rx="70" ry="24" /><ellipse cx="860" cy="80" rx="46" ry="30" /></g>
    <g opacity="0.8"><ellipse cx="1500" cy="300" rx="80" ry="26" /><ellipse cx="1540" cy="284" rx="50" ry="30" /></g>
  </g>

  <path d="M90 474 q70 -46 150 -16 q40 -22 90 -4 q30 8 50 20 z" fill="#2e9a90" opacity="0.6" />
  <path d="M1380 474 q50 -24 110 -6 q30 -10 60 6 z" fill="#2e9a90" opacity="0.45" />
  <rect y="470" width="1600" height="200" fill="url(#pl-sea)" />
  <g fill="#ffffff">
    {#each glints as g (g.x)}<rect class="glint" x={g.x} y={g.y} width={g.w} height="3" rx="1.5" style:animation-delay="{g.d}s" />{/each}
  </g>
  <g class="waves" fill="none" stroke="#ffffff" stroke-linecap="round">
    <path d={wave(560, 6, 120)} stroke-width="3" stroke-opacity="0.35" />
    <path class="w2" d={wave(600, 9, 160)} stroke-width="4" stroke-opacity="0.5" />
  </g>
  <path class="foam" d="M-20 652 C 300 626, 600 668, 900 640 S 1400 622, 1620 650 L1620 672 C 1300 650 900 690 600 680 S 200 662 -20 684 Z" fill="#ffffff" opacity="0.75" />
  <path d="M-20 660 C 300 634, 600 676, 900 648 S 1400 630, 1620 658 L1620 900 L-20 900 Z" fill="url(#pl-sand)" />
  <g fill="#dcbb7d" opacity="0.6">
    <ellipse cx="240" cy="760" rx="60" ry="6" /><ellipse cx="620" cy="840" rx="90" ry="7" /><ellipse cx="1450" cy="820" rx="70" ry="6" />
  </g>

  <!-- umbrella and towel -->
  <rect x="1060" y="770" width="240" height="78" rx="8" fill="#ff7a7a" transform="rotate(-5 1180 810)" />
  <rect x="1060" y="796" width="240" height="18" fill="#ffffff" opacity="0.8" transform="rotate(-5 1180 810)" />
  <line x1="1196" y1="560" x2="1214" y2="790" stroke="#8a5a34" stroke-width="7" stroke-linecap="round" />
  <path d="M1040 600 Q1196 450 1352 600 Q1326 588 1300 600 Q1274 588 1248 600 Q1222 588 1196 600 Q1170 588 1144 600 Q1118 588 1092 600 Q1066 588 1040 600 Z" fill="#ff5f6d" />
  <path d="M1196 488 Q1150 520 1144 600 Q1170 588 1196 600 Q1222 588 1248 600 Q1242 520 1196 488 Z" fill="#ffffff" opacity="0.9" />
  <circle cx="1196" cy="486" r="7" fill="#8a5a34" />

  <!-- ball, starfish, shells -->
  <g transform="translate(930 806)">
    <circle r="34" fill="#ffffff" />
    <path d="M0 -34 A34 34 0 0 1 29 -17 L0 0 Z" fill="#ff5f6d" /><path d="M29 17 A34 34 0 0 1 0 34 L0 0 Z" fill="#ffd23f" />
    <path d="M-29 17 A34 34 0 0 1 -29 -17 L0 0 Z" fill="#3fa9f5" /><circle r="6" fill="#ffffff" />
  </g>
  <path d="M380 790 l10 22 24 3 -18 16 5 24 -21 -12 -21 12 5 -24 -18 -16 24 -3 z" fill="#ff9b73" />
  <path d="M520 860 q14 -26 28 0 z" fill="#f7c6b4" /><path d="M1500 760 q12 -22 24 0 z" fill="#f7c6b4" />

  <g class="gulls" fill="none" stroke="#2f4d63" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M520 230 q14 -14 28 0 q14 -14 28 0" /><path d="M600 270 q10 -10 20 0 q10 -10 20 0" /><path d="M980 200 q12 -12 24 0 q12 -12 24 0" />
  </g>
</svg>

<style>
  .clouds { animation: drift 46s ease-in-out infinite alternate; }
  .waves { animation: roll 9s linear infinite; }
  .w2 { animation: roll2 13s linear infinite; }
  .foam { animation: lap 6s ease-in-out infinite alternate; }
  .glint { animation: glint 3.2s ease-in-out infinite; opacity: 0.2; }
  .gulls { animation: bob 4s ease-in-out infinite alternate; }
  @keyframes drift { to { transform: translateX(90px); } }
  @keyframes roll { to { transform: translateX(-120px); } }
  @keyframes roll2 { to { transform: translateX(160px); } }
  @keyframes lap { to { transform: translateY(6px); } }
  @keyframes glint { 50% { opacity: 0.85; } }
  @keyframes bob { to { transform: translate(30px, -14px); } }
</style>
