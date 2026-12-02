<script lang="ts">
  import { focusOnMount } from "../lib/ui/focus";
  import Icon from "./Icon.svelte";
  import CategoryIcon from "./CategoryIcon.svelte";
  import { app, guard, reloadEntries } from "../lib/app.svelte";
  import { addSub } from "../lib/db/habits";
  import { portal } from "../lib/ui/portal";

  // Choose a habit, then (if it has some) one of its sub-habits: the list of
  // habits; a habit without sub-habits is chosen at once, one with
  // sub-habits unfolds them ("Sport, sans précision" is there too). A
  // sub-habit can be created from here.
  let { habitId = null, subId = null, label, none = "Aucune", onchange }: {
    habitId?: string | null;
    subId?: string | null;
    label: string;
    /** Label of the "no habit" choice (empty: not offered). */
    none?: string;
    onchange: (habitId: string | null, subId: string | null) => void;
  } = $props();

  const habits = $derived(app.categories.filter((c) => !c.isSystem));
  const current = $derived(habits.find((h) => h.id === habitId));
  const currentSub = $derived(app.habitSubs.find((s) => s.id === subId));

  let open = $state(false);
  let level = $state<string | null>(null); // habit whose sub-habits are shown
  let root: HTMLDivElement;
  let pop: HTMLDivElement | undefined = $state();
  let place = $state({ top: 0, left: 0, width: 0, above: false });
  let adding = $state(false);
  let newName = $state("");

  function toggle() {
    open = !open;
    if (!open) return;
    level = habitId && app.habitSubs.some((s) => s.habitId === habitId) ? habitId : null;
    adding = false;
    const r = root.getBoundingClientRect();
    const H = 300;
    const above = window.innerHeight - r.bottom < H + 12 && r.top > H;
    place = { top: above ? r.top - 4 : r.bottom + 4, left: r.left, width: Math.max(r.width, 260), above };
  }
  function choose(h: string | null, s: string | null) {
    onchange(h, s);
    open = false;
    root.querySelector("button")?.focus();
  }
  function clickHabit(id: string) {
    if (app.habitSubs.some((s) => s.habitId === id)) level = id;
    else choose(id, null);
  }
  async function create() {
    const name = newName.trim();
    const h = level;
    if (!name || !h) return;
    const id = await guard(async () => { const r = await addSub(h, name); await reloadEntries(); return r; });
    if (id) { newName = ""; adding = false; choose(h, id); }
  }

  $effect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.contains(t) && !pop?.contains(t)) open = false;
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); open = false; } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  });
  const levelHabit = $derived(habits.find((h) => h.id === level));
</script>

<div class="hp" bind:this={root}>
  <button type="button" class="trigger" class:placeholder={!current} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onclick={toggle}>
    {#if current}
      <CategoryIcon icon={current.icon} color={current.color} size={15} />
      <span class="text">{current.name}{#if currentSub}{" "}<span class="sep">›</span>{" "}{currentSub.name}{/if}</span>
    {:else}
      <span class="text">{none || "Choisir une habitude"}</span>
    {/if}
    <Icon name="chevron-down" size={14} />
  </button>
  {#if open}
    <div class="pop glass-strong anim-drop" bind:this={pop} use:portal role="listbox" aria-label={label}
      style:left="{place.left}px" style:width="{place.width}px"
      style:top={place.above ? "auto" : `${place.top}px`} style:bottom={place.above ? `${window.innerHeight - place.top}px` : "auto"}>
      {#if level && levelHabit}
        <button type="button" class="back" onclick={() => (level = null)}><Icon name="chevron-left" size={14} /> Toutes les habitudes</button>
        <p class="head"><CategoryIcon icon={levelHabit.icon} color={levelHabit.color} size={15} /> {levelHabit.name}</p>
        {#each app.habitSubs.filter((s) => s.habitId === level) as s (s.id)}
          <button type="button" class="opt" class:on={habitId === level && subId === s.id} role="option" aria-selected={habitId === level && subId === s.id}
            onclick={() => choose(level, s.id)}>
            <span class="text">{s.name}</span>
            {#if habitId === level && subId === s.id}<Icon name="check" size={14} />{/if}
          </button>
        {/each}
        <button type="button" class="opt muted" class:on={habitId === level && !subId} role="option" aria-selected={habitId === level && !subId}
          onclick={() => choose(level, null)}>
          <span class="text">{levelHabit.name}, sans précision</span>
          {#if habitId === level && !subId}<Icon name="check" size={14} />{/if}
        </button>
        {#if adding}
          <div class="add">
            <input bind:value={newName} use:focusOnMount placeholder="Nouvelle sous-habitude"
              onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); create(); } }} />
            <button type="button" class="ui-btn sm primary" onclick={create} disabled={!newName.trim()}>OK</button>
          </div>
        {:else}
          <button type="button" class="opt new" onclick={() => (adding = true)}><Icon name="plus" size={13} /> Nouvelle sous-habitude</button>
        {/if}
      {:else}
        {#if none}
          <button type="button" class="opt muted" class:on={!habitId} role="option" aria-selected={!habitId} onclick={() => choose(null, null)}>
            <span class="text">{none}</span>
            {#if !habitId}<Icon name="check" size={14} />{/if}
          </button>
        {/if}
        {#each habits as h (h.id)}
          {@const n = app.habitSubs.filter((s) => s.habitId === h.id).length}
          <button type="button" class="opt" class:on={habitId === h.id} role="option" aria-selected={habitId === h.id} onclick={() => clickHabit(h.id)}>
            <CategoryIcon icon={h.icon} color={h.color} size={15} />
            <span class="text">{h.name}</span>
            {#if n}<span class="n">{n} sous-habitude{n > 1 ? "s" : ""}</span><Icon name="chevron-right" size={14} />
            {:else if habitId === h.id}<Icon name="check" size={14} />{/if}
          </button>
        {/each}
      {/if}
    </div>
  {/if}
</div>

<style>
  .hp { position: relative; display: flex; min-width: 0; }
  .trigger {
    display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; padding: 8px 11px; border-radius: 8px;
    border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; text-align: left; cursor: pointer;
  }
  .trigger:hover, .trigger[aria-expanded="true"] { border-color: var(--accent); }
  .placeholder .text { color: var(--text-muted); }
  .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sep { color: var(--text-muted); }
  .pop { position: fixed; z-index: var(--z-popover); max-height: 320px; overflow: auto; padding: 4px; border-radius: 10px; display: flex; flex-direction: column; gap: 1px; }
  .opt, .back {
    display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 10px; border: none; border-radius: 6px;
    background: none; color: var(--text); font: inherit; font-size: 14px; text-align: left; cursor: pointer;
  }
  .opt:hover, .back:hover { background: var(--accent-soft); }
  .opt.on { font-weight: 600; }
  .opt.on :global(svg:last-child) { color: var(--accent); }
  .opt.muted .text { color: var(--text-2); }
  .opt.new { color: var(--accent); font-size: 13px; }
  .n { font-size: 12px; color: var(--text-muted); }
  .back { color: var(--text-muted); font-size: 13px; }
  .head { display: flex; align-items: center; gap: 8px; margin: 2px 10px 4px; padding-bottom: 6px; border-bottom: 1px solid var(--border); font-weight: 600; font-size: 13px; }
  .add { display: flex; gap: 6px; padding: 4px; }
  .add input { flex: 1; min-width: 0; padding: 6px 9px; border-radius: 6px; border: 1px solid var(--accent); background: var(--surface); color: var(--text); font: inherit; outline: none; }
</style>
