<script lang="ts">
  // Full sun: turning rays, drifting clouds, green hills, sunflowers, butterflies.
  const rays = Array.from({ length: 18 }, (_, i) => (i * 360) / 18);
  const flowers = [
    { x: 150, y: 900, h: 230, s: 1.1 }, { x: 300, y: 900, h: 170, s: 0.85 }, { x: 1300, y: 900, h: 200, s: 1 },
    { x: 1450, y: 900, h: 260, s: 1.15 }, { x: 1560, y: 900, h: 160, s: 0.8 },
  ];
  const petals = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  const dots = Array.from({ length: 40 }, (_, i) => ({ x: (i * 397) % 1600, y: 760 + ((i * 53) % 120), c: i % 3 }));
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="so-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffc94d" /><stop offset="0.5" stop-color="#ffe395" /><stop offset="1" stop-color="#fff6d6" />
    </linearGradient>
    <radialGradient id="so-glow">
      <stop offset="0" stop-color="#fffbe6" /><stop offset="0.4" stop-color="#fff1b0" stop-opacity="0.8" /><stop offset="1" stop-color="#fff1b0" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#so-sky)" />
  <g class="rays" fill="#fff7d8" opacity="0.45">
    {#each rays as a (a)}<path d="M800 250 L 790 -700 L 810 -700 Z" transform="rotate({a} 800 250)" />{/each}
    {#each rays as a (a)}<path d="M800 250 L 760 -900 L 840 -900 Z" transform="rotate({a + 10} 800 250)" opacity="0.5" />{/each}
  </g>
  <circle cx="800" cy="250" r="260" fill="url(#so-glow)" />
  <circle cx="800" cy="250" r="110" fill="#fff3a6" />
  <circle cx="800" cy="250" r="90" fill="#ffe061" />

  <g class="clouds" fill="#ffffff">
    <g opacity="0.95"><ellipse cx="260" cy="200" rx="100" ry="36" /><ellipse cx="310" cy="174" rx="64" ry="44" /><ellipse cx="210" cy="186" rx="56" ry="32" /></g>
    <g opacity="0.85"><ellipse cx="1320" cy="150" rx="110" ry="34" /><ellipse cx="1380" cy="128" rx="66" ry="42" /><ellipse cx="1270" cy="138" rx="50" ry="30" /></g>
    <g opacity="0.7"><ellipse cx="1100" cy="380" rx="70" ry="22" /><ellipse cx="1130" cy="366" rx="40" ry="24" /></g>
  </g>

  <path d="M-20 640 Q 260 540 560 610 T 1100 590 T 1620 600 L1620 900 L-20 900 Z" fill="#cfe58a" />
  <path d="M-20 700 Q 300 620 640 690 T 1240 670 T 1620 690 L1620 900 L-20 900 Z" fill="#a9d66e" />
  <path d="M-20 770 Q 380 700 760 770 T 1620 750 L1620 900 L-20 900 Z" fill="#86c25a" />
  {#each dots as d, i (i)}<circle cx={d.x} cy={d.y} r="5" fill={["#ffffff", "#ff8fb1", "#ffd23f"][d.c]} />{/each}

  {#each flowers as f, i (f.x)}
    <g class="flower" style:animation-delay="{-i * 1.3}s" style:transform-origin="{f.x}px {f.y}px">
      <path d="M{f.x} {f.y} q -10 -{f.h / 2} 0 -{f.h}" stroke="#4e8f37" stroke-width={8 * f.s} fill="none" stroke-linecap="round" />
      <path d="M{f.x - 2} {f.y - f.h * 0.45} q -50 -30 -70 6 q 40 10 70 -6 z" fill="#5ea544" />
      <path d="M{f.x + 2} {f.y - f.h * 0.6} q 50 -30 70 6 q -40 10 -70 -6 z" fill="#5ea544" />
      <g transform="translate({f.x} {f.y - f.h}) scale({f.s})">
        {#each petals as a (a)}<ellipse cx="0" cy="-38" rx="11" ry="26" fill="#ffc21f" transform="rotate({a})" />{/each}
        <circle r="26" fill="#7a4518" /><circle r="16" fill="#5c3010" />
      </g>
    </g>
  {/each}

  <g class="fly">
    <g class="bfly" transform="translate(560 420)"><ellipse class="wing" cx="-9" cy="0" rx="11" ry="15" fill="#ff8fb1" /><ellipse class="wing r" cx="9" cy="0" rx="11" ry="15" fill="#ff8fb1" /><rect x="-2" y="-10" width="4" height="22" rx="2" fill="#5c3010" /></g>
    <g class="bfly b2" transform="translate(1060 500)"><ellipse class="wing" cx="-8" cy="0" rx="10" ry="13" fill="#7cc7ff" /><ellipse class="wing r" cx="8" cy="0" rx="10" ry="13" fill="#7cc7ff" /><rect x="-2" y="-9" width="4" height="19" rx="2" fill="#5c3010" /></g>
  </g>
</svg>

<style>
  .rays { transform-box: view-box; transform-origin: 800px 250px; animation: turn 140s linear infinite; }
  .clouds { animation: drift 50s ease-in-out infinite alternate; }
  .flower { transform-box: view-box; animation: sway 5s ease-in-out infinite alternate; }
  .fly { animation: wander 18s ease-in-out infinite alternate; }
  .wing { transform-box: fill-box; transform-origin: right center; animation: flap 0.35s ease-in-out infinite alternate; }
  .wing.r { transform-origin: left center; }
  @keyframes turn { to { transform: rotate(360deg); } }
  @keyframes drift { to { transform: translateX(80px); } }
  @keyframes sway { from { transform: rotate(-2deg); } to { transform: rotate(2deg); } }
  @keyframes wander { 50% { transform: translate(120px, -60px); } to { transform: translate(-60px, 40px); } }
  @keyframes flap { to { transform: scaleX(0.25); } }
</style>
