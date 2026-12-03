/**
 * The running work session: started from the home block, the top bar or
 * /focus; at its end a notification (the ones held meanwhile follow) and
 * the music started with it pauses. Survives a restart of LifeOS.
 */
import { app } from "../app.svelte";
import { endSession, runningSession, setPlanned, startSession } from "../db/sessions";
import { linkIndex } from "../links/index";
import type { LinkItem } from "../links/links";
import { mediaAction, refreshMedia, shownPlayer } from "../media/player.svelte";
import { notify, quiet, releaseHeld } from "../notify";
import { hoursText, remainingMs, type WorkSession } from "./sessions";

export const focus = $state({
  running: null as WorkSession | null,
  /** Name of what it is for. */
  title: "",
  now: Date.now(),
  quiet: false,
  /** Start dialog open. */
  dialog: false,
});

let timer: ReturnType<typeof setInterval> | undefined;
let musicByUs = false;

async function titleOf(s: WorkSession): Promise<string> {
  if (!s.targetKind || !s.targetId) return s.label || "Séance";
  const item = (await linkIndex()).find((i) => i.kind === s.targetKind && i.id === s.targetId);
  return item?.title ?? (s.label || "Séance");
}

function tick() {
  focus.now = Date.now();
  const s = focus.running;
  if (!s) return;
  const left = remainingMs(s, focus.now);
  if (left === 0) void finish(new Date(Date.parse(s.startedAt) + s.plannedMinutes * 60_000).toISOString(), true);
}

function run(s: WorkSession, title: string) {
  focus.running = s;
  focus.title = title;
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  tick();
}

/** At start: a session left running (LifeOS closed) goes on, or ends at its planned end. */
export async function initFocus(): Promise<void> {
  const s = await runningSession();
  if (s) run(s, await titleOf(s));
}

export async function startFocus(opts: { item: LinkItem | null; label: string; minutes: number; quiet: boolean; music: boolean }) {
  const s = await startSession({
    label: opts.label, targetKind: opts.item?.kind ?? null, targetId: opts.item?.id ?? null, plannedMinutes: opts.minutes,
  });
  focus.quiet = quiet.on = opts.quiet;
  run(s, opts.item?.title ?? (opts.label.trim() || "Séance"));
  musicByUs = false;
  if (opts.music) {
    await refreshMedia();
    const p = shownPlayer();
    if (p && p.status !== "Playing") { await mediaAction(p, "PlayPause"); musicByUs = true; }
  }
  app.sessionsVersion++;
}

async function finish(endedAt: string, reachedEnd: boolean) {
  const s = focus.running;
  if (!s) return;
  focus.running = null;
  clearInterval(timer);
  await endSession(s.id, endedAt);
  const minutes = (Date.parse(endedAt) - Date.parse(s.startedAt)) / 60_000;
  focus.quiet = quiet.on = false;
  if (musicByUs) {
    const p = shownPlayer();
    if (p?.status === "Playing") await mediaAction(p, "PlayPause");
    musicByUs = false;
  }
  if (reachedEnd) {
    await notify({ title: "Séance terminée", body: `${hoursText(minutes)} sur ${focus.title}. Une pause ?`, icon: "alarm-clock", view: "dashboard" }, app.settings.notifyStyle, true);
  }
  await releaseHeld();
  app.sessionsVersion++;
}

/** Stop now (the time spent so far is kept). */
export const stopFocus = () => finish(new Date().toISOString(), false);

/** Add minutes to the running session. */
export async function extendFocus(minutes: number) {
  const s = focus.running;
  if (!s) return;
  const planned = (s.plannedMinutes || Math.ceil((Date.now() - Date.parse(s.startedAt)) / 60_000)) + minutes;
  await setPlanned(s.id, planned);
  focus.running = { ...s, plannedMinutes: planned };
}
