<script lang="ts">
  import { rng } from "./rand";
  // Forest at dusk: moon, mist, three rows of pines, fireflies.
  const r = rng(7);
  /** A pine: three stacked triangles, base centred on x. */
  function pine(x: number, base: number, h: number): string {
    const w = h * 0.42;
    let d = `M${x - w * 0.08} ${base} h${w * 0.16} v${-h * 0.12} h${-w * 0.16} z`;
    for (let t = 0; t < 3; t++) {
      const top = base - h + t * h * 0.22;
      const bot = base - h * 0.1 - (2 - t) * h * 0.2;
      const half = w * (0.55 + t * 0.22);
      d += ` M${x} ${top} L${x + half} ${bot} L${x - half} ${bot} Z`;
    }
    return d;
  }
  const row = (n: number, base: number, hMin: number, hMax: number, jitter: number) =>
    Array.from({ length: n }, (_, i) => pine((i + 0.5) * (1700 / n) - 50 + (r() - 0.5) * jitter, base + r() * 30, hMin + r() * (hMax - hMin))).join(" ");
  const back = row(26, 640, 150, 230, 40);
  const mid = row(15, 720, 230, 330, 60);
  const front = [pine(60, 930, 560), pine(220, 950, 430), pine(1400, 950, 470), pine(1560, 930, 600)].join(" ");
  const flies = Array.from({ length: 20 }, () => ({ x: 120 + r() * 1360, y: 500 + r() * 330, d: r() * 6, t: 3 + r() * 3 }));
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="sb-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#091a14" /><stop offset="0.55" stop-color="#163d30" /><stop offset="1" stop-color="#2b5a45" />
    </linearGradient>
    <radialGradient id="sb-moon"><stop offset="0" stop-color="#eef8df" stop-opacity="0.5" /><stop offset="1" stop-color="#eef8df" stop-opacity="0" /></radialGradient>
    <radialGradient id="sb-fly"><stop offset="0" stop-color="#eaff9c" /><stop offset="0.3" stop-color="#d8ff70" stop-opacity="0.6" /><stop offset="1" stop-color="#d8ff70" stop-opacity="0" /></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sb-sky)" />
  <circle cx="1230" cy="160" r="150" fill="url(#sb-moon)" />
  <circle cx="1230" cy="160" r="46" fill="#eef6e2" />
  <path d="M-20 560 L180 430 L320 520 L520 390 L700 500 L900 410 L1080 520 L1300 420 L1460 500 L1620 440 L1620 900 L-20 900 Z" fill="#1a4434" opacity="0.8" />
  <path d={back} fill="#163a2c" />
  <rect class="mist" x="-200" y="560" width="2000" height="70" rx="35" fill="#e8fff2" opacity="0.07" />
  <path d={mid} fill="#0f2b20" />
  <rect class="mist m2" x="-200" y="700" width="2000" height="60" rx="30" fill="#e8fff2" opacity="0.06" />
  <path d="M-20 820 Q 400 770 800 810 T 1620 800 L1620 900 L-20 900 Z" fill="#0a1d15" />
  {#each flies as f, i (i)}
    <circle class="fly" cx={f.x} cy={f.y} r="9" fill="url(#sb-fly)" style:animation-delay="{f.d}s" style:animation-duration="{f.t}s" />
  {/each}
  <path d={front} fill="#06130d" />
</svg>

<style>
  .mist { animation: mist 40s ease-in-out infinite alternate; }
  .m2 { animation-duration: 55s; animation-direction: alternate-reverse; }
  .fly { opacity: 0; animation: blink 4s ease-in-out infinite; }
  @keyframes mist { to { transform: translateX(160px); } }
  @keyframes blink { 50% { opacity: 1; transform: translate(6px, -10px); } }
</style>
