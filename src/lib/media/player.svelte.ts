/**
 * Shared "now playing" state: the media players read from Rust every
 * 1.5 s while a block shows them (every 6 s when the window is hidden),
 * the cover of the shown track, and the play/pause/next/previous/seek
 * buttons.
 */
import { invoke } from "@tauri-apps/api/core";
import { pickPlayer, positionNow, startedPlaying, type MediaPlayer } from "./media";

export const media = $state({
  players: [] as MediaPlayer[],
  /** Date.now() of the last read (positions move on from there). */
  readAt: 0,
  /** Player chosen by hand among several. */
  chosen: null as string | null,
  /** Cover data URL by artUrl (null: none or not an image). */
  art: {} as Record<string, string | null>,
  loaded: false,
});

export const shownPlayer = () => pickPlayer(media.players, media.chosen);

let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function loadArt(url: string) {
  if (!url || url in media.art) return;
  media.art[url] = null;
  try {
    media.art[url] = await invoke<string | null>("media_art", { url });
  } catch {
    // No cover: the music icon stays.
  }
  // Keep only a few covers.
  const keys = Object.keys(media.art);
  if (keys.length > 8) delete media.art[keys[0]];
}

export async function refreshMedia() {
  let players: MediaPlayer[] = [];
  try {
    players = await invoke<MediaPlayer[]>("media_players");
  } catch {
    // No session bus: nothing plays.
  }
  // Something started elsewhere: show it, even over a choice made by hand.
  const started = media.loaded ? startedPlaying(media.players, players) : null;
  if (started && media.chosen && started !== media.chosen) media.chosen = null;
  media.players = players;
  media.readAt = Date.now();
  media.loaded = true;
  const p = shownPlayer();
  if (p?.artUrl) void loadArt(p.artUrl);
}

function loop() {
  timer = setTimeout(async () => {
    await refreshMedia();
    if (users > 0) loop();
  }, document.hidden ? 6000 : 1500);
}

/** Start reading while a component shows the players; returns the stop. */
export function useMedia(): () => void {
  users++;
  if (users === 1) {
    void refreshMedia();
    loop();
  }
  return () => {
    users--;
    if (users === 0) clearTimeout(timer);
  };
}

type Action = "PlayPause" | "Next" | "Previous";

/** Move the playing positions to now, before a change by hand. */
function settle() {
  const now = Date.now();
  media.players = media.players.map((p) => ({ ...p, positionUs: positionNow(p, now - media.readAt) }));
  media.readAt = now;
}
function patch(bus: string, change: Partial<MediaPlayer>) {
  media.players = media.players.map((p) => (p.bus === bus ? { ...p, ...change } : p));
}

async function send(p: MediaPlayer, args: Record<string, unknown>, recheckMs: number) {
  try {
    await invoke("media_control", { bus: p.bus, ...args });
  } catch {
    // The player went away: the next read shows it.
  }
  setTimeout(refreshMedia, recheckMs);
}

export function mediaAction(p: MediaPlayer, action: Action) {
  if (action === "PlayPause") {
    // Answer the click at once; the next read confirms.
    settle();
    patch(p.bus, { status: p.status === "Playing" ? "Paused" : "Playing" });
  }
  return send(p, { action }, action === "PlayPause" ? 300 : 500);
}

export function mediaSeek(p: MediaPlayer, positionUs: number) {
  settle();
  patch(p.bus, { positionUs });
  return send(p, { action: "SetPosition", trackId: p.trackId, positionUs: Math.round(positionUs) }, 300);
}
