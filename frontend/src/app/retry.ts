// One schedule for whatever got no answer: again after 1, 2, 5 and 10 s, then every 10 s. On screen for 5 minutes, then
// once a minute; hidden and not playing it rests. Opening the page or the network coming back asks at once.
export const STEPS = [1000, 2000, 5000, 10_000];
const LONG_AFTER = 5 * 60_000;
const LONG = 60_000;
/** Missed tries after which the library counts as away, and after which a stream or a controlled device is given up. */
export const AWAY_AFTER = 2;
export const GIVE_UP_AFTER = 4;

let playing = () => false;
/** The player says whether sound plays (set by it: this file knows no player). */
export const retryWhilePlaying = (fn: () => boolean) => void (playing = fn);

export interface Retry {
  /** No answer: plan the next try. Answers how many tries have been missed since the first failure (0 for that one). */
  miss(): number;
  /** An answer, or no longer wanted: the count starts over. */
  ok(): void;
  /** Try now, if one is waiting. */
  now(): void;
  readonly waiting: boolean;
  /** Not needed any more (what showed it is gone). */
  end(): void;
}

const all = new Set<{ wake: () => void }>();

/** `hidden`: also in the background, once a minute (what other devices must find there). */
export function retrying(run: () => void, hidden = false): Retry {
  let fails = 0, since = 0, timer: ReturnType<typeof setTimeout> | undefined, waiting = false;
  const quiet = () => document.visibilityState === "hidden" && !playing();
  const resting = () => !hidden && quiet();
  const fire = () => {
    if (resting()) return; // `wake` goes on
    waiting = false;
    run();
  };
  const me = {
    miss() {
      since ||= Date.now();
      fails++;
      waiting = true;
      clearTimeout(timer);
      timer = setTimeout(fire, Date.now() - since > LONG_AFTER || (quiet() && fails > GIVE_UP_AFTER) ? LONG : STEPS[Math.min(fails, STEPS.length) - 1]);
      return fails - 1;
    },
    ok() {
      clearTimeout(timer);
      fails = since = 0;
      waiting = false;
    },
    now() {
      if (!waiting) return;
      clearTimeout(timer);
      since = Date.now();
      waiting = false;
      run();
    },
    get waiting() { return waiting; },
    end() { me.ok(); all.delete(me); },
    wake() { if (!quiet()) me.now(); },
  };
  all.add(me);
  return me;
}

/** The server answered after a break: whatever waits for its next try goes now. */
export const serverAnswers = () => all.forEach((r) => r.wake());
if (typeof window !== "undefined") {
  const wake = serverAnswers;
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
}
