<script lang="ts">
  // Goofy city of the future: pastel capsule towers, a sun in sunglasses,
  // a monorail going by, flying saucers bobbing.
  const windows = (x: number, y: number, cols: number, rows: number, gap: number) =>
    Array.from({ length: cols * rows }, (_, i) => ({ cx: x + (i % cols) * gap, cy: y + Math.floor(i / cols) * gap }));
</script>

<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="ci-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd8ff" /><stop offset="0.6" stop-color="#d9ccff" /><stop offset="1" stop-color="#ffd1ef" />
    </linearGradient>
    <linearGradient id="ci-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff59a" stop-opacity="0.7" /><stop offset="1" stop-color="#fff59a" stop-opacity="0" /></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#ci-sky)" />

  <!-- sun with sunglasses -->
  <g transform="translate(1320 160)">
    <circle r="94" fill="#fff6c4" opacity="0.55" /><circle r="72" fill="#ffd84d" />
    <rect x="-52" y="-18" width="44" height="26" rx="12" fill="#2a2150" /><rect x="8" y="-18" width="44" height="26" rx="12" fill="#2a2150" />
    <rect x="-10" y="-12" width="20" height="5" rx="2" fill="#2a2150" />
    <rect x="-44" y="-14" width="14" height="5" rx="2.5" fill="#ffffff" opacity="0.6" /><rect x="16" y="-14" width="14" height="5" rx="2.5" fill="#ffffff" opacity="0.6" />
    <path d="M-26 26 Q0 48 26 26" stroke="#2a2150" stroke-width="6" fill="none" stroke-linecap="round" />
  </g>

  <g class="clouds" fill="#ffffff" opacity="0.9">
    <g><ellipse cx="240" cy="140" rx="80" ry="30" /><ellipse cx="290" cy="118" rx="54" ry="38" /><ellipse cx="190" cy="128" rx="44" ry="26" /></g>
    <g><ellipse cx="880" cy="110" rx="70" ry="24" /><ellipse cx="920" cy="94" rx="44" ry="30" /></g>
  </g>

  <!-- far skyline -->
  <g fill="#b9b0f5" opacity="0.55">
    <rect x="60" y="420" width="70" height="300" rx="35" /><rect x="380" y="380" width="60" height="340" rx="30" />
    <rect x="700" y="440" width="90" height="280" rx="20" /><rect x="1030" y="360" width="70" height="360" rx="35" />
    <rect x="1320" y="430" width="80" height="290" rx="40" /><circle cx="1500" cy="470" r="60" /><rect x="1490" y="470" width="20" height="250" />
  </g>

  <!-- saucers -->
  <g class="ufo">
    <path d="M440 260 L400 380 L480 380 Z" fill="url(#ci-beam)" />
    <ellipse cx="440" cy="250" rx="70" ry="18" fill="#9aa6c8" /><path d="M408 246 Q440 196 472 246 Z" fill="#b9f3ff" />
    <circle cx="400" cy="254" r="5" fill="#ff6fb5" /><circle cx="440" cy="260" r="5" fill="#ffe14d" /><circle cx="480" cy="254" r="5" fill="#6be3a0" />
  </g>
  <g class="ufo u2">
    <ellipse cx="1080" cy="230" rx="46" ry="12" fill="#c7a6ff" /><path d="M1058 227 Q1080 194 1102 227 Z" fill="#d9fbff" />
    <circle cx="1052" cy="232" r="4" fill="#ffffff" /><circle cx="1108" cy="232" r="4" fill="#ffffff" />
  </g>

  <!-- towers -->
  <g>
    <rect x="150" y="360" width="130" height="420" rx="65" fill="#ff9ecf" />
    {#each windows(180, 430, 3, 5, 34) as w, i (i)}<circle cx={w.cx} cy={w.cy} r="11" fill="#fff4fb" stroke="#e67fb4" stroke-width="3" />{/each}
    <line x1="215" y1="360" x2="215" y2="300" stroke="#7b6cf0" stroke-width="6" /><circle class="blink" cx="215" cy="294" r="11" fill="#ff5f6d" />

    <rect x="330" y="520" width="170" height="260" rx="24" fill="#8fd3ff" />
    <path d="M320 530 Q415 420 510 530 Z" fill="#c6ecff" />
    {#each windows(360, 570, 4, 4, 34) as w, i (i)}<rect x={w.cx - 10} y={w.cy - 9} width="20" height="18" rx="6" fill="#ffffff" opacity="0.85" />{/each}

    <rect x="580" y="430" width="26" height="350" fill="#a48cff" />
    <circle cx="593" cy="410" r="62" fill="#c3a6ff" />
    <ellipse cx="593" cy="414" rx="104" ry="20" fill="none" stroke="#ffe08a" stroke-width="10" transform="rotate(-14 593 414)" />
    <circle cx="573" cy="392" r="12" fill="#ffffff" opacity="0.7" />

    <g transform="rotate(4 790 780)">
      <rect x="720" y="470" width="140" height="310" rx="14" fill="#ffe08a" />
      <path d="M720 470 l35 -40 l35 40 l35 -40 l35 40 Z" fill="#ffc94d" />
      {#each windows(745, 510, 3, 6, 42) as w, i (i)}<circle cx={w.cx} cy={w.cy} r="9" fill="#fff8de" stroke="#e0b240" stroke-width="3" />{/each}
    </g>

    <rect x="930" y="400" width="110" height="380" rx="55" fill="#9ff0c4" />
    <ellipse cx="985" cy="520" rx="80" ry="26" fill="#7ad9a8" /><ellipse cx="985" cy="512" rx="80" ry="20" fill="#bff7da" />
    <ellipse cx="985" cy="650" rx="70" ry="22" fill="#7ad9a8" /><ellipse cx="985" cy="643" rx="70" ry="17" fill="#bff7da" />
    <circle cx="985" cy="440" r="18" fill="#ffffff" opacity="0.8" />

    <rect x="1120" y="560" width="200" height="220" rx="100" fill="#ffb68a" />
    {#each windows(1160, 620, 4, 3, 40) as w, i (i)}<circle cx={w.cx} cy={w.cy} r="12" fill="#fff1e6" />{/each}
    <rect x="1350" y="470" width="90" height="310" rx="18" fill="#c3a6ff" />
    <circle cx="1395" cy="470" r="45" fill="#e2d3ff" /><line x1="1395" y1="425" x2="1395" y2="380" stroke="#7b6cf0" stroke-width="6" />
    <circle class="blink b2" cx="1395" cy="374" r="9" fill="#6be3a0" />
  </g>

  <!-- monorail -->
  <path d="M-20 640 C 300 590 600 690 900 640 S 1400 600 1620 640" fill="none" stroke="#7b6cf0" stroke-width="12" stroke-linecap="round" />
  {#each [120, 460, 800, 1140, 1480] as x (x)}<rect x={x - 6} y="640" width="12" height="140" fill="#9b8ff5" />{/each}
  <g class="train">
    <rect x="0" y="584" width="170" height="44" rx="22" fill="#ff6fb5" /><rect x="150" y="584" width="70" height="44" rx="22" fill="#ff6fb5" />
    {#each [24, 64, 104, 144] as x (x)}<rect x={x} y="594" width="26" height="16" rx="8" fill="#ffffff" />{/each}
    <path d="M190 594 h20 a12 12 0 0 1 0 24 h-20 z" fill="#b9f3ff" />
  </g>

  <path d="M-20 780 Q 400 760 800 785 T 1620 775 L1620 900 L-20 900 Z" fill="#b8f0cc" />
  <path d="M-20 840 Q 500 810 900 845 T 1620 830 L1620 900 L-20 900 Z" fill="#e7e1ff" />
  <g fill="#ff9ecf"><circle cx="120" cy="805" r="10" /><circle cx="660" cy="800" r="8" /><circle cx="1260" cy="803" r="10" /></g>
</svg>

<style>
  .clouds { animation: drift 40s ease-in-out infinite alternate; }
  .ufo { animation: bob 3s ease-in-out infinite alternate; }
  .u2 { animation-duration: 4.2s; animation-delay: -1s; }
  .blink { animation: blink 1.4s steps(2, jump-none) infinite; }
  .b2 { animation-delay: -0.7s; }
  .train { animation: ride 16s linear infinite; }
  @keyframes drift { to { transform: translateX(70px); } }
  @keyframes bob { from { transform: translate(0, 0); } to { transform: translate(24px, -16px); } }
  @keyframes blink { 50% { opacity: 0.25; } }
  @keyframes ride { from { transform: translate(-300px, 30px); } 50% { transform: translate(800px, -10px); } to { transform: translate(1900px, 30px); } }
</style>
