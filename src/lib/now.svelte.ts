/**
 * One clock for the whole page: `now` every 30 s (every second while a
 * clock with seconds is shown), `today` changes at midnight. Blocks read it
 * instead of running their own timers, and nothing stays frozen on yesterday.
 */
import { today as dayOf } from "./dates";

export const clock = $state({ now: new Date(), today: dayOf() });

let timer: ReturnType<typeof setInterval> | undefined;
let fastUsers = 0;

function tick() {
  const d = new Date();
  clock.now = d;
  const t = dayOf(d);
  if (t !== clock.today) clock.today = t;
}

function restart() {
  clearInterval(timer);
  timer = setInterval(tick, fastUsers > 0 ? 1000 : 30_000);
}

/** Start the shared clock (once); returns the function to call on destroy. */
export function useClock(everySecond = false): () => void {
  if (everySecond) fastUsers++;
  if (!timer || everySecond) restart();
  tick();
  return () => {
    if (everySecond) { fastUsers--; restart(); }
  };
}
