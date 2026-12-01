<script lang="ts">
  // Island notification (one window at the top centre of each screen, own
  // process, see src-tauri/src/island.rs): a pill that springs open with the
  // reminder, like the iPhone Dynamic Island, then folds back and goes away.
  // Hover keeps it open; a click opens LifeOS; ✕ closes it on every screen.
  import { onMount } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { listen } from "@tauri-apps/api/event";
  import Icon from "./components/Icon.svelte";
  import { enqueue, parseNote, showFor, type IslandNote } from "./lib/island";
  import { loadSettings, reloadStoreFromDisk } from "./lib/settings";
  import { applyAppearance } from "./lib/theme";

  type Phase = "hidden" | "pill" | "open";
  let phase = $state<Phase>("hidden");
  let current = $state<IslandNote | null>(null);
  let queue = $state<IslandNote[]>([]);
  const seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let remaining = 0;
  let started = 0;
  /** Bumped on each step: a late timer of an old step does nothing. */
  let step = 0;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** Pill sizes (see the CSS) and its gap to the top of the window. */
  const SIZE: Record<Phase, [number, number]> = { hidden: [0, 0], pill: [128, 34], open: [440, 84] };
  const TOP = 6;
  // Only the pill takes clicks; the rest of the window lets them through.
  $effect(() => {
    const [w, h] = SIZE[phase];
    const x = Math.round((window.innerWidth - w) / 2);
    invoke("island_hit", { x: w ? x - 2 : 0, y: w ? TOP - 2 : 0, width: w ? w + 4 : 0, height: h ? h + 4 : 0 }).catch(() => {});
  });

  /** Fold away and hide the window, whatever went wrong before. */
  function hideWindow() {
    phase = "hidden";
    invoke("island_hide").catch(() => {});
  }

  /** The theme may have changed in LifeOS since the last note. */
  async function refreshTheme() {
    try {
      await reloadStoreFromDisk();
      const s = await loadSettings();
      applyAppearance({ style: s.style, theme: s.theme, accent: s.accent });
    } catch (e) {
      console.error("island theme", e);
    }
  }

  function add(raw: unknown) {
    const n = parseNote(raw);
    if (!n) return;
    queue = enqueue(queue, current, n, seen);
    if (!current) next().catch((e) => { console.error("island", e); hideWindow(); });
  }

  /** Show the next note, or fold away and hide the window. */
  async function next() {
    const my = ++step;
    const n = queue[0];
    if (!n) {
      phase = phase === "hidden" ? "hidden" : "pill";
      await wait(320);
      if (my !== step) return;
      phase = "hidden";
      await wait(360);
      if (my === step) hideWindow();
      return;
    }
    queue = queue.slice(1);
    seen.add(n.id);
    current = n;
    if (phase === "hidden") {
      // At most 1 s for the theme: the note shows anyway.
      await Promise.race([refreshTheme(), wait(1000)]);
      if (my !== step) return;
      phase = "pill";
      await wait(260);
      if (my !== step) return;
    }
    phase = "open";
    schedule(showFor(n));
  }

  function schedule(ms: number) {
    clearTimeout(timer);
    remaining = ms;
    started = Date.now();
    timer = setTimeout(close, ms);
  }

  /** Fold the current note back into the pill, then go on. */
  function close() {
    clearTimeout(timer);
    current = null;
    phase = "pill";
    const my = ++step;
    setTimeout(() => { if (my === step) next().catch((e) => { console.error("island", e); hideWindow(); }); }, 380);
  }

  function pause() {
    if (!current) return;
    clearTimeout(timer);
    remaining = Math.max(0, remaining - (Date.now() - started));
  }
  function resume() {
    if (current) schedule(Math.max(remaining, 2500));
  }

  /** Closed on any screen: close it here too. */
  function dismissed(id: string) {
    seen.add(id);
    queue = queue.filter((q) => q.id !== id);
    if (current?.id === id) close();
  }

  function open() {
    if (!current) return;
    invoke("widget_open_app", { view: current.view ?? "agenda" }).catch((e) => console.error("open", e));
    invoke("island_dismiss", { id: current.id }).catch(() => dismissed(current!.id));
  }
  function dismiss(e: Event) {
    e.stopPropagation();
    if (current) invoke("island_dismiss", { id: current.id }).catch(() => dismissed(current!.id));
  }

  onMount(() => {
    void refreshTheme();
    const offNote = listen<unknown>("island://note", (e) => add(e.payload));
    const offDismiss = listen<string>("island://dismiss", (e) => dismissed(e.payload));
    invoke<unknown[]>("island_ready").then((notes) => notes.forEach(add)).catch((e) => console.error("island", e));
    return () => {
      offNote.then((f) => f());
      offDismiss.then((f) => f());
      clearTimeout(timer);
    };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div class="island {phase}" onmouseenter={pause} onmouseleave={resume} onclick={open}
  role="alert" aria-live="assertive" title={current ? "Ouvrir dans LifeOS" : undefined}>
  {#if current}
    <div class="content">
      <span class="ic"><Icon name={current.icon ?? "bell"} size={20} /></span>
      <span class="txt">
        <strong>{current.title}</strong>
        {#if current.body}<span>{current.body}</span>{/if}
      </span>
      <span class="side">
        {#if current.when}<span class="when">{current.when}</span>{/if}
        {#if queue.length}<span class="more">+{queue.length}</span>{/if}
      </span>
      <button class="x" aria-label="Fermer" onclick={dismiss}><Icon name="x" size={14} /></button>
    </div>
  {/if}
  <span class="mini" aria-hidden="true"><Icon name="bell" size={13} /><i></i></span>
</div>

<style>
  :global(html), :global(body) { background: transparent !important; }
  .island {
    position: absolute; top: 6px; left: 50%; translate: -50% 0;
    width: 128px; height: 34px; border-radius: 17px; overflow: hidden; cursor: pointer;
    background: var(--popup); color: var(--text);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38), 0 0 0 1px var(--border);
    transition:
      width 520ms var(--ease-spring), height 520ms var(--ease-spring), border-radius 520ms var(--ease-spring),
      opacity 200ms var(--ease), scale 260ms var(--ease-spring);
    user-select: none;
  }
  .island.hidden { opacity: 0; scale: 0.4; }
  .island.open { width: 440px; height: 84px; border-radius: 30px; }
  /* Accent glow when it opens. */
  .island.open::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 70%, transparent);
    animation: glow 1.6s var(--ease) 1 forwards;
  }
  @keyframes glow { from { opacity: 1; } to { opacity: 0.25; } }

  .content {
    position: absolute; inset: 0; display: grid; grid-template-columns: 44px 1fr auto; gap: 12px; align-items: center;
    padding: 0 18px 0 16px; opacity: 0; transition: opacity 180ms var(--ease);
  }
  .open .content { opacity: 1; transition-delay: 170ms; }
  .ic {
    display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent);
  }
  .txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .txt strong { font-size: 15px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt span { font-size: 13px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .side { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
  .when { font-size: 13px; font-weight: 600; color: var(--accent); font-variant-numeric: tabular-nums; }
  .more { font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--surface-strong); color: var(--text-muted); }
  .x {
    position: absolute; top: 6px; left: 8px; display: grid; place-items: center; width: 22px; height: 22px; padding: 0;
    border: 1px solid var(--border); border-radius: 50%; background: var(--popup); color: var(--text-muted); cursor: pointer;
    opacity: 0; transition: opacity 140ms var(--ease);
  }
  .island:hover .x { opacity: 1; }
  .x:hover { color: var(--text); }

  /* Folded pill: a bell on the left, an accent dot on the right. */
  .mini {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: space-between; padding: 0 12px;
    color: var(--text-muted); opacity: 0; transition: opacity 160ms var(--ease);
  }
  .mini i { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
  .pill .mini { opacity: 1; transition-delay: 120ms; }

  @media (prefers-reduced-motion: reduce) {
    .island { transition-duration: 1ms; }
  }
</style>
