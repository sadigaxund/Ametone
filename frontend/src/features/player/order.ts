// Play order for a list: identity, or a shuffle fixed for one pass. Pure functions; playback.ts applies them.

/** Fisher-Yates over `ids`. */
function shuffleInPlace(ids: number[]): number[] {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  return ids;
}

export const identityOrder = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A shuffled order of `n` indexes. `first` (the playing track) leads it; `notFirst` (the track that just ended) is kept
 *  from the front, so it never plays twice in a row. */
export function shuffledOrder(n: number, first: number | null, notFirst: number | null = null): number[] {
  const rest = shuffleInPlace(identityOrder(n).filter((i) => i !== first));
  if (first == null && notFirst != null && rest.length > 1 && rest[0] === notFirst) {
    const k = 1 + Math.floor(Math.random() * (rest.length - 1));
    [rest[0], rest[k]] = [rest[k]!, rest[0]!];
  }
  return first == null ? rest : [first, ...rest];
}

/** Order for a list starting at `start`, given the shuffle setting. Returns the order and the start position. */
export function startOrder(n: number, start: number, shuffle: boolean): { order: number[]; pos: number } {
  return shuffle ? { order: shuffledOrder(n, start), pos: 0 } : { order: identityOrder(n), pos: start };
}

/** The place in `order`, kept while queued tracks play. Only an order that no longer fits its list (`n` tracks) gives the
 *  place of the track playing now, `cur`. */
export const placeIn = (order: number[], pos: number, cur: number, n: number) =>
  order.length === n && order[pos] !== undefined ? pos : Math.max(0, cur);

/** Keep history bounded: enough to walk back a long session, small enough to hold in memory. */
export const HISTORY_MAX = 200;

/** The order and the place in it once the tracks with `keep` false are out of the list. */
export function orderWithout(order: number[], pos: number, keep: boolean[]): { order: number[]; pos: number } {
  let n = 0;
  const moved = keep.map((k) => (k ? n++ : -1));
  const still = (part: number[]) => part.flatMap((i) => (keep[i] ? [moved[i]!] : []));
  return { order: still(order), pos: Math.max(0, still(order.slice(0, pos + 1)).length - 1) };
}
