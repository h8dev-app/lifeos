<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../Icon.svelte";
  import { activePlayers, artistLine, formatDuration, playerName, positionNow } from "../../lib/media/media";
  import { media, mediaAction, mediaSeek, shownPlayer, useMedia } from "../../lib/media/player.svelte";

  // What plays on the computer: cover, title, artist, album, where it plays
  // (Spotify, Deezer, Firefox…), the position, and the buttons. Several
  // players: chips to switch.
  onMount(() => useMedia());

  const p = $derived(shownPlayer());
  const others = $derived(activePlayers(media.players));
  const cover = $derived(p?.artUrl ? media.art[p.artUrl] ?? null : null);
  const playing = $derived(p?.status === "Playing");

  // The position moves on between two reads.
  let now = $state(Date.now());
  $effect(() => {
    if (!playing) return;
    const t = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(t);
  });
  const pos = $derived(p ? positionNow(p, Math.max(now, media.readAt) - media.readAt) : 0);
  const pct = $derived(p && p.lengthUs > 0 ? Math.min(100, (pos / p.lengthUs) * 100) : 0);
  const seekable = $derived(!!p && p.canSeek && p.lengthUs > 0 && !!p.trackId);

  function seekAt(e: MouseEvent) {
    if (!p || !seekable) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    mediaSeek(p, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * p.lengthUs);
  }
  function seekKey(e: KeyboardEvent) {
    if (!p || !seekable) return;
    const step = e.key === "ArrowRight" ? 5e6 : e.key === "ArrowLeft" ? -5e6 : 0;
    if (!step) return;
    e.preventDefault();
    mediaSeek(p, Math.max(0, Math.min(p.lengthUs, pos + step)));
  }
</script>

{#if !media.loaded}
  <p class="wait">…</p>
{:else if !p}
  <p class="ui-empty"><b>Rien en lecture</b>Lance Spotify, Deezer ou une vidéo dans le navigateur : le titre s'affiche ici.</p>
{:else}
  <div class="music">
    <div class="top">
      <div class="cover" aria-hidden="true">
        {#if cover}<img src={cover} alt="" />{:else}<Icon name="music" size={26} />{/if}
      </div>
      <div class="info">
        <span class="src">
          {#if playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
          {#if others.length > 1}
            {#each others as o (o.bus)}
              <button class="who" class:on={o.bus === p.bus} onclick={() => (media.chosen = o.bus)}
                title={o.status === "Playing" ? "En lecture" : "En pause"}>{playerName(o)}</button>
            {/each}
          {:else}
            <span>{playerName(p)}{playing ? "" : " · en pause"}</span>
          {/if}
        </span>
        <b class="title" title={p.title}>{p.title}</b>
        {#if artistLine(p)}<span class="artist" title={artistLine(p)}>{artistLine(p)}</span>{/if}
        {#if p.album}<span class="album" title={p.album}>{p.album}</span>{/if}
      </div>
    </div>
    <div class="bottom">
      {#if p.lengthUs > 0}
        <span class="time">{formatDuration(pos)}</span>
        <div class="bar" class:seekable role="slider" tabindex={seekable ? 0 : -1} aria-label="Position dans le titre"
          aria-valuemin={0} aria-valuemax={Math.round(p.lengthUs / 1e6)} aria-valuenow={Math.round(pos / 1e6)}
          aria-valuetext="{formatDuration(pos)} sur {formatDuration(p.lengthUs)}"
          onclick={seekAt} onkeydown={seekKey}>
          <span style:width="{pct}%"></span>
        </div>
        <span class="time">{formatDuration(p.lengthUs)}</span>
      {:else}
        <span class="grow"></span>
      {/if}
      <div class="ctrl">
        <button class="ui-btn ghost icon sm" disabled={!p.canPrevious} onclick={() => mediaAction(p, "Previous")} aria-label="Titre précédent" title="Précédent">
          <Icon name="skip-back" size={16} />
        </button>
        <button class="play" disabled={playing ? !p.canPause : !p.canPlay} onclick={() => mediaAction(p, "PlayPause")}
          aria-label={playing ? "Pause" : "Lecture"} title={playing ? "Pause" : "Lecture"}>
          <Icon name={playing ? "pause" : "play"} size={17} />
        </button>
        <button class="ui-btn ghost icon sm" disabled={!p.canNext} onclick={() => mediaAction(p, "Next")} aria-label="Titre suivant" title="Suivant">
          <Icon name="skip-forward" size={16} />
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .wait { color: var(--text-muted); }
  /* Fills the block body (a flex column). */
  .music { flex: 1; display: flex; flex-direction: column; gap: var(--sp-3); min-height: 0; }
  .top { display: flex; align-items: center; gap: var(--sp-3); min-height: 0; flex: 1; }
  .cover {
    flex-shrink: 0; width: 84px; aspect-ratio: 1; border-radius: var(--r-md); overflow: hidden; display: grid; place-items: center;
    background: color-mix(in srgb, var(--accent) 16%, var(--surface)); color: var(--accent);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
  }
  .cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .src { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: var(--fs-2xs); color: var(--text-muted); margin-bottom: 2px; }
  .who {
    padding: 1px 7px; border-radius: var(--r-pill); border: 1px solid var(--border); background: none;
    color: var(--text-muted); font: inherit; cursor: pointer;
  }
  .who.on { color: var(--text); border-color: var(--accent); }
  .title {
    font: 600 var(--fs-md) / 1.25 var(--font); color: var(--text);
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
  }
  .artist, .album { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .artist { font-size: var(--fs-sm); color: var(--text-2); }
  .album { font-size: var(--fs-xs); color: var(--text-muted); }

  /* Small equalizer: moves while playing. */
  .eq { display: inline-flex; align-items: flex-end; gap: 2px; height: 10px; }
  .eq i { width: 2px; height: 3px; border-radius: 1px; background: var(--accent); }
  .eq i { animation: eq 0.9s ease-in-out infinite alternate; }
  .eq i:nth-child(2) { animation-delay: -0.3s; }
  .eq i:nth-child(3) { animation-delay: -0.6s; }
  @keyframes eq { from { height: 3px; } to { height: 10px; } }
  @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 8px; } }

  .bottom { display: flex; align-items: center; gap: var(--sp-2); }
  .grow { flex: 1; }
  .time { font: 500 var(--fs-2xs) var(--font); color: var(--text-muted); font-variant-numeric: tabular-nums; min-width: 30px; }
  .time:first-child { text-align: right; }
  .bar { position: relative; flex: 1; min-width: 40px; height: 14px; display: flex; align-items: center; outline: none; }
  .bar::before { content: ""; position: absolute; left: 0; right: 0; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--text) 14%, transparent); }
  .bar span { position: relative; height: 4px; border-radius: 2px; background: var(--accent); transition: width 0.5s linear; }
  .bar.seekable { cursor: pointer; }
  .bar.seekable:hover::before, .bar.seekable:hover span, .bar:focus-visible::before, .bar:focus-visible span { height: 6px; }
  .bar:focus-visible { box-shadow: 0 0 0 2px var(--accent-soft); border-radius: 4px; }
  .ctrl { display: flex; align-items: center; gap: 2px; }
  .play {
    width: 36px; height: 36px; border-radius: 50%; border: none; display: grid; place-items: center; cursor: pointer;
    background: var(--accent); color: var(--on-accent); transition: transform var(--dur-1) var(--ease-spring), filter var(--dur-1);
  }
  .play:hover:not(:disabled) { transform: scale(1.06); filter: brightness(1.08); }
  .play:disabled { opacity: 0.4; cursor: default; }

  /* Low block: small cover, one line of title, no album nor times. */
  @container (max-height: 205px) {
    .cover { width: 46px; border-radius: var(--r-sm); }
    .album, .time { display: none; }
    .title { -webkit-line-clamp: 1; line-clamp: 1; font-size: var(--fs-sm); }
    .artist { font-size: var(--fs-xs); }
    .src { margin-bottom: 0; }
    .music { gap: var(--sp-2); }
    .play { width: 32px; height: 32px; }
  }
  /* Narrow block: the buttons go under the bar. */
  @container (max-width: 320px) {
    .bottom { flex-wrap: wrap; }
    .ctrl { width: 100%; justify-content: center; }
  }
  /* Tall block (or screen widget): big cover above. */
  @container (min-height: 340px) {
    .top { flex-direction: column; align-items: flex-start; }
    .cover { width: min(100%, 180px, 40cqh); }
    .title { font-size: var(--fs-lg); }
  }
</style>
