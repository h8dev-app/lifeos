<script lang="ts">
  import { rng } from "./rand";
  // Darkest: black sky full of stars, thin moon, a shooting star now and then.
  const r = rng(42);
  const stars = Array.from({ length: 170 }, (_, i) => ({ x: r() * 1600, y: r() * 760, s: 0.4 + r() * 1.3, o: 0.25 + r() * 0.65, tw: i % 9 === 0, d: r() * 5 }));
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <radialGradient id="mn-sky" cx="0.5" cy="1.1" r="1">
      <stop offset="0" stop-color="#140f26" /><stop offset="0.45" stop-color="#06050c" /><stop offset="1" stop-color="#000000" />
    </radialGradient>
    <mask id="mn-crescent"><rect width="1600" height="900" fill="#fff" /><circle cx="1246" cy="158" r="40" fill="#000" /></mask>
    <linearGradient id="mn-trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0" /><stop offset="1" stop-color="#ffffff" /></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#mn-sky)" />
  <g fill="#ffffff">
    {#each stars as s, i (i)}<circle class:tw={s.tw} cx={s.x} cy={s.y} r={s.s} opacity={s.o} style:animation-delay="{s.d}s" />{/each}
  </g>
  <circle cx="1230" cy="170" r="42" fill="#efe9d6" mask="url(#mn-crescent)" />
  <g class="shoot"><rect x="300" y="200" width="160" height="2" rx="1" fill="url(#mn-trail)" transform="rotate(18 380 201)" /></g>
  <path d="M-20 900 L-20 820 Q 260 780 560 816 T 1100 800 Q 1360 780 1620 810 L1620 900 Z" fill="#030306" />
  <path d="M-20 820 Q 260 780 560 816 T 1100 800 Q 1360 780 1620 810" fill="none" stroke="#2a2148" stroke-width="1.5" opacity="0.6" />
</svg>

<style>
  .tw { animation: tw 3.5s ease-in-out infinite; }
  .shoot { opacity: 0; animation: shoot 11s ease-in infinite; }
  @keyframes tw { 50% { opacity: 0.1; } }
  @keyframes shoot {
    0%, 86% { opacity: 0; transform: translate(0, 0); }
    88% { opacity: 1; }
    96% { opacity: 0; transform: translate(520px, 170px); }
    100% { opacity: 0; transform: translate(520px, 170px); }
  }
</style>
