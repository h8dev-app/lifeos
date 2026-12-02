import { describe, expect, it } from "vitest";
import { activePlayers, artistLine, formatDuration, pickPlayer, playerName, positionNow, startedPlaying, type MediaPlayer } from "./media";

const player = (bus: string, status: string, title = "Titre", more: Partial<MediaPlayer> = {}): MediaPlayer => ({
  bus: `org.mpris.MediaPlayer2.${bus}`, identity: "", desktop: "", status, title, artists: [], album: "", artUrl: "", url: "",
  trackId: "/t/1", lengthUs: 200_000_000, positionUs: 10_000_000, rate: 1,
  canNext: true, canPrevious: true, canPlay: true, canPause: true, canSeek: true, ...more,
});

describe("playerName", () => {
  it("knows the usual players", () => {
    expect(playerName(player("spotify", "Playing", "x", { identity: "Spotify" }))).toBe("Spotify");
    expect(playerName(player("deezer", "Playing", "x", { desktop: "dev.aunetx.deezer" }))).toBe("Deezer");
    expect(playerName(player("firefox.instance_1_42", "Playing", "x", { identity: "Mozilla Firefox" }))).toBe("Firefox");
    expect(playerName(player("chromium.instance123", "Playing", "x", { identity: "Chromium" }))).toBe("Chromium");
  });
  it("falls back to the identity, then the bus name", () => {
    expect(playerName(player("mpv", "Playing", "x", { identity: "mpv Media Player" }))).toBe("mpv Media Player");
    expect(playerName(player("rhythmbox", "Playing"))).toBe("rhythmbox");
  });
});

describe("pickPlayer", () => {
  const spotify = player("spotify", "Paused");
  const firefox = player("firefox", "Playing");
  it("prefers what plays", () => {
    expect(pickPlayer([spotify, firefox], null)?.bus).toBe(firefox.bus);
  });
  it("keeps the one chosen by hand while it is there", () => {
    expect(pickPlayer([spotify, firefox], spotify.bus)?.bus).toBe(spotify.bus);
    expect(pickPlayer([firefox], spotify.bus)?.bus).toBe(firefox.bus);
    expect(pickPlayer([spotify, player("firefox", "Paused")], null)?.bus).toBe(spotify.bus);
  });
  it("sees a player that starts playing", () => {
    expect(startedPlaying([spotify, firefox], [{ ...spotify, status: "Playing" }, firefox])).toBe(spotify.bus);
    expect(startedPlaying([spotify, firefox], [spotify, firefox])).toBeNull();
    expect(startedPlaying([], [firefox])).toBe(firefox.bus);
  });
  it("skips stopped players and players without a title", () => {
    expect(activePlayers([player("a", "Stopped"), player("b", "Playing", " ")])).toEqual([]);
    expect(pickPlayer([player("a", "Stopped")], null)).toBeNull();
  });
});

describe("positionNow", () => {
  it("moves on while playing, up to the end", () => {
    expect(positionNow(player("a", "Playing"), 2000)).toBe(12_000_000);
    expect(positionNow(player("a", "Paused"), 2000)).toBe(10_000_000);
    expect(positionNow(player("a", "Playing", "x", { positionUs: 199_000_000 }), 5000)).toBe(200_000_000);
    expect(positionNow(player("a", "Playing", "x", { lengthUs: 0 }), 1000)).toBe(11_000_000);
  });
});

describe("formatDuration / artistLine", () => {
  it("formats", () => {
    expect(formatDuration(187_400_000)).toBe("3:07");
    expect(formatDuration(3_765_000_000)).toBe("1:02:45");
    expect(formatDuration(-5)).toBe("0:00");
    expect(artistLine(player("a", "Playing", "x", { artists: ["Queen", "", "David Bowie"] }))).toBe("Queen, David Bowie");
  });
});
