<script lang="ts">
  import type { SceneId } from "../../lib/theme";
  import Plage from "./Plage.svelte";
  import Palmiers from "./Palmiers.svelte";
  import Soleil from "./Soleil.svelte";
  import Sousbois from "./Sousbois.svelte";
  import Sapins from "./Sapins.svelte";
  import Minuit from "./Minuit.svelte";
  import Neon from "./Neon.svelte";
  import Cite from "./Cite.svelte";

  // Illustrated background of an ambiance. The stage keeps the 16:9 drawing
  // covering the screen, anchored at the bottom (the ground stays visible).
  // `still`: no animation (previews in Réglages).
  let { id, still = false }: { id: SceneId; still?: boolean } = $props();
</script>

<div class="scene" class:still aria-hidden="true">
  <div class="stage">
    {#if id === "plage"}<Plage />
    {:else if id === "palmiers"}<Palmiers />
    {:else if id === "soleil"}<Soleil />
    {:else if id === "sousbois"}<Sousbois />
    {:else if id === "sapins"}<Sapins />
    {:else if id === "minuit"}<Minuit />
    {:else if id === "neon"}<Neon {still} />
    {:else if id === "cite"}<Cite />{/if}
  </div>
</div>

<style>
  .scene { position: absolute; inset: 0; overflow: hidden; container-type: size; pointer-events: none; }
  .stage {
    position: absolute; left: 50%; bottom: 0; transform: translateX(-50%);
    width: max(100cqw, calc(100cqh * 16 / 9)); aspect-ratio: 16 / 9;
  }
  .stage :global(svg) { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .still :global(*) { animation: none !important; }
  @media (prefers-reduced-motion: reduce) {
    .scene :global(*) { animation: none !important; }
  }
</style>
