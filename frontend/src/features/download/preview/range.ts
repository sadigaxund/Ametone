export interface RangeContext {
  duration: number;
  trimSilence: boolean;
  leading: number;
  trailing: number;
  /** Handles the silence does not move. */
  keep?: { start: boolean; end: boolean };
}

export const MIN_WINDOW = 10;

/** A native `<input type=range step=1>` keeps integer seconds within [0, duration]. */
export const sanitizeSecond = (v: number, duration: number) => Math.max(0, Math.min(Math.floor(duration), Math.round(v)));

/** `updateRangeUI`: silence bounds first, then the 10 s minimum window. */
export function normalizeRange(startIn: number, endIn: number, c: RangeContext): [number, number] {
  let start = startIn;
  let end = endIn;
  if (c.trimSilence) {
    const minAllowed = c.leading || 0;
    const maxAllowed = c.duration - (c.trailing || 0);
    if (start < minAllowed && !c.keep?.start) start = minAllowed;
    if (end > maxAllowed && !c.keep?.end) end = maxAllowed;
  }
  if (end - start < MIN_WINDOW) {
    const minAllowed = c.trimSilence ? c.leading || 0 : 0;
    const maxAllowed = c.trimSilence ? c.duration - (c.trailing || 0) : c.duration;
    if (start + MIN_WINDOW <= maxAllowed) end = start + MIN_WINDOW;
    else start = Math.max(minAllowed, end - MIN_WINDOW);
  }
  return [sanitizeSecond(start, c.duration), sanitizeSecond(end, c.duration)];
}
