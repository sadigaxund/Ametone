// How old a message from the server is: a page that slept gets them all at once when it wakes. Told from the server's
// time in each message against the quickest one of this connection, so the two clocks need not agree.
let least = Infinity;
/** What is asked of this device counts this long (the server's own limit, HANDOVER_S and SEND_S in playback.py). */
const COUNTS_S = 9;

export const beginAge = () => void (least = Infinity);
export function noteTime(now: number | undefined): number {
  if (typeof now !== "number") return 0; // an older server does not say
  const d = Date.now() / 1000 - now;
  least = Math.min(least, d);
  return d - least;
}
/** Too old to act on: who asked has gone on without this device. */
export const isOver = (now: number | undefined) => noteTime(now) > COUNTS_S;
