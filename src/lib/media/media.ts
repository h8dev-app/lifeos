/**
 * What plays on the computer (Spotify, Deezer, a browser tab…), as listed by
 * Rust from MPRIS (src-tauri/src/media.rs). Pure logic: which player to
 * show, its name, the position now.
 */

export interface MediaPlayer {
  bus: string;
  identity: string;
  desktop: string;
  status: "Playing" | "Paused" | "Stopped" | string;
  title: string;
  artists: string[];
  album: string;
  artUrl: string;
  url: string;
  trackId: string;
  /** Microseconds, 0 when unknown. */
  lengthUs: number;
  positionUs: number;
  rate: number;
  canNext: boolean;
  canPrevious: boolean;
  canPlay: boolean;
  canPause: boolean;
  canSeek: boolean;
}

const KNOWN: [RegExp, string][] = [
  [/spotify/i, "Spotify"],
  [/deezer/i, "Deezer"],
  [/firefox/i, "Firefox"],
  [/chromium/i, "Chromium"],
  [/chrome/i, "Chrome"],
  [/brave/i, "Brave"],
  [/vlc/i, "VLC"],
];

/** Short name of the player: "Spotify", "Deezer", "Firefox"… */
export function playerName(p: Pick<MediaPlayer, "bus" | "identity" | "desktop">): string {
  for (const [re, name] of KNOWN) if (re.test(p.desktop) || re.test(p.bus)) return name;
  for (const [re, name] of KNOWN) if (re.test(p.identity)) return name;
  return p.identity || p.bus.replace("org.mpris.MediaPlayer2.", "").split(".")[0];
}

/** Players worth showing: something loaded (a title), not stopped. */
export const activePlayers = (players: MediaPlayer[]) => players.filter((p) => p.title.trim() && p.status !== "Stopped");

/**
 * The player to show: the one chosen by hand while it is there, else the
 * first one playing, else the first paused one.
 */
export function pickPlayer(players: MediaPlayer[], chosen: string | null): MediaPlayer | null {
  const list = activePlayers(players);
  return list.find((p) => p.bus === chosen) ?? list.find((p) => p.status === "Playing") ?? list[0] ?? null;
}

/** A player that starts playing (it was not before) takes over a choice made by hand. */
export const startedPlaying = (before: MediaPlayer[], after: MediaPlayer[]): string | null =>
  after.find((p) => p.status === "Playing" && !before.some((b) => b.bus === p.bus && b.status === "Playing"))?.bus ?? null;

/** Position now (µs): the one read `elapsedMs` ago, moved on while playing. */
export function positionNow(p: Pick<MediaPlayer, "status" | "positionUs" | "lengthUs" | "rate">, elapsedMs: number): number {
  let pos = p.positionUs;
  if (p.status === "Playing") pos += Math.max(0, elapsedMs) * 1000 * (p.rate > 0 ? p.rate : 1);
  if (p.lengthUs > 0) pos = Math.min(pos, p.lengthUs);
  return Math.max(0, pos);
}

/** 3:07, or 1:02:45 past one hour. */
export function formatDuration(us: number): string {
  const total = Math.max(0, Math.floor(us / 1_000_000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** "Queen, David Bowie"; empty when unknown. */
export const artistLine = (p: Pick<MediaPlayer, "artists">) => p.artists.filter((a) => a.trim()).join(", ");
